import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import {
    findSubscription,
    cancelUnlessUnpaid
} from "#server/modules/billing/internal/subscription-repo.ts";
import { cancelSubscription } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { fakeQueue } from "#server/test/queue.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";

const d1 = await startTestD1();
const db = openDb(d1);

let workspaces = 0;
async function newWorkspace() {
    workspaces += 1;
    return seedWorkspace(db, `Workspace ${workspaces}`, `owner${workspaces}@example.test`);
}

async function cancelAs(member: { id: number; workspaceId: number }, id: number | string) {
    const cookie = await cookieOf(member);
    return send(d1, "POST", `/api/subscriptions/${id}/cancel`, { cookie });
}

function refundsOf(id: number) {
    return db.all(sql`
        SELECT kind, amount_cents AS amountCents, status, provider_ref AS providerRef
        FROM payments
        WHERE subscription_id = ${id}
    `);
}

async function statusOf(id: number) {
    const row = await db.get<{ status: string }>(sql`
        SELECT status FROM subscriptions WHERE id = ${id}
    `);
    return row.status;
}

test("an owner cancels, and the unused days wait to be refunded", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    const res = await cancelAs(owner, subscriptionId);
    expect(res.status).toBe(200);
    const { refundCents } = (await res.json()) as { refundCents: number };
    // The clock moves on between the seed and the request, so the last cent may be gone.
    expect([1999, 2000]).toContain(refundCents);
    expect(await statusOf(subscriptionId)).toBe("cancelled");
    expect(await refundsOf(subscriptionId)).toMatchObject([
        { kind: "refund", status: "pending", amountCents: refundCents, providerRef: null }
    ]);
});

// The whole use case on a real database, at a date the test chooses. That is why it takes `now`.
test("halfway through the period, exactly half of the money goes back", async () => {
    const { workspaceId, subscriptionId: id } = await newWorkspace();
    const { middle } = await db.get<{ middle: number }>(sql`
        SELECT (starts_at + ends_at) / 2 AS middle FROM subscriptions WHERE id = ${id}
    `);
    const halfway = new Date(middle);
    expect(await cancelSubscription(db, fakeQueue().queue, workspaceId, { id }, halfway)).toEqual({ refundCents: 1500 });
    expect(await refundsOf(id)).toMatchObject([{ status: "pending", amountCents: 1500 }]);
});

test("an unpaid invoice stops the cancellation, and nothing is written", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    await db.run(sql`
        INSERT INTO invoices (subscription_id, amount_cents, status)
        VALUES (${subscriptionId}, 500, 'unpaid')
    `);
    const res = await cancelAs(owner, subscriptionId);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "unpaid_invoice" });
    expect(await statusOf(subscriptionId)).toBe("active");
    expect(await refundsOf(subscriptionId)).toEqual([]);
});

test("a paid invoice doesn't stop it", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    await db.run(sql`
        INSERT INTO invoices (subscription_id, amount_cents, status)
        VALUES (${subscriptionId}, 500, 'paid')
    `);
    expect((await cancelAs(owner, subscriptionId)).status).toBe(200);
});

test("ten cancellations at once: one succeeds, and one refund is recorded", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    const responses = await Promise.all(
        Array.from({ length: 10 }, () => cancelAs(owner, subscriptionId))
    );
    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([200, ...Array(9).fill(409)]);
    expect(await refundsOf(subscriptionId)).toHaveLength(1);
});

test("the write refuses by itself when the facts changed after they were loaded", async () => {
    const { subscriptionId: id } = await newWorkspace();
    expect(await cancelUnlessUnpaid(db, id, 100, new Date())).toBe("cancelled");
    expect(await cancelUnlessUnpaid(db, id, 100, new Date())).toBe("already_cancelled");
    expect(await refundsOf(id)).toHaveLength(1);
});

test("another request cancels between the read and the write", async () => {
    const { workspaceId, subscriptionId: id } = await newWorkspace();
    const now = new Date();
    const result = await cancelSubscription(db, fakeQueue().queue, workspaceId, { id }, now, {
        findSubscription: async (...args) => {
            const found = await findSubscription(...args); // the real one: "active"
            // The other request:
            await cancelSubscription(db, fakeQueue().queue, workspaceId, { id }, now);
            return found;
        }
    });
    expect(result).toEqual({ error: "already_cancelled" });
    expect(await refundsOf(id)).toHaveLength(1);
});

test("with nothing to give back, no refund is recorded", async () => {
    const { subscriptionId: id } = await newWorkspace();
    expect(await cancelUnlessUnpaid(db, id, 0, new Date())).toBe("cancelled");
    expect(await statusOf(id)).toBe("cancelled");
    expect(await refundsOf(id)).toEqual([]);
});

test("another workspace's subscription doesn't exist for you", async () => {
    const theirs = await newWorkspace();
    const mine = await newWorkspace();
    expect((await cancelAs(mine.owner, theirs.subscriptionId)).status).toBe(404);
    expect(await statusOf(theirs.subscriptionId)).toBe("active");
});

test("only an owner may cancel", async () => {
    const { workspaceId, subscriptionId } = await newWorkspace();
    const user = await seedMember(db, workspaceId, "not-the-owner@example.test", "USER");
    expect((await cancelAs(user, subscriptionId)).status).toBe(403);
    expect(await statusOf(subscriptionId)).toBe("active");
});

test("an id that isn't a number is refused before the use case", async () => {
    const { owner } = await newWorkspace();
    const res = await cancelAs(owner, "abc");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_input" });
});

test("everyone in the workspace sees its subscription, and nobody else's", async () => {
    await newWorkspace();
    const { workspaceId, subscriptionId } = await newWorkspace();
    const user = await seedMember(db, workspaceId, "reader@example.test", "USER");
    const res = await send(d1, "GET", "/api/subscriptions", { cookie: await cookieOf(user) });
    expect(res.status).toBe(200);
    const { subscriptions: list } = (await res.json()) as { subscriptions: object[] };
    expect(list).toMatchObject([
        { id: subscriptionId, plan: "Small", seatLimit: 5, status: "active" }
    ]);
    expect((await send(d1, "GET", "/api/subscriptions")).status).toBe(401);
});
