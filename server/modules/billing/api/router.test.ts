import { count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { expect, test } from "vitest";
import { app } from "#server/app/app.ts";
import { openDb } from "#server/db/client.ts";
import type { AppEnv, Member } from "#server/env.ts";
import { recordCancellation } from "#server/modules/billing/internal/subscription-repo.ts";
import {
    invoices,
    payments,
    plans,
    subscriptions
} from "#server/modules/billing/schema/index.ts";
import { tenants } from "#server/modules/identity/schema/index.ts";
import { startTestD1 } from "#server/test/db.ts";
import { billingRouter } from "./index.ts";

const d1 = await startTestD1();
const db = openDb(d1);
const plan = await db
    .insert(plans)
    .values({ name: "Small", priceCents: 3000, seatLimit: 5 })
    .returning()
    .get();

const DAY = 24 * 60 * 60 * 1000;

// A workspace with an active subscription, 10 days into a period of 30 days that cost 30.00.
async function seedSubscription() {
    const tenant = await db.insert(tenants).values({ name: "Acme" }).returning().get();
    const now = Date.now();
    const subscription = await db
        .insert(subscriptions)
        .values({
            tenantId: tenant.id,
            planId: plan.id,
            status: "active",
            startsAt: new Date(now - 10 * DAY),
            endsAt: new Date(now + 20 * DAY),
            paidCents: 3000
        })
        .returning()
        .get();
    return { tenantId: tenant.id, id: subscription.id };
}

// The real router, with someone already signed in.
function cancelAs(member: Pick<Member, "tenantId" | "role">, id: number | string) {
    const signedIn = new Hono<AppEnv>()
        .use(async (c, next) => {
            c.set("member", { id: 1, ...member });
            await next();
        })
        .route("/", billingRouter);
    return signedIn.request(`/${id}/cancel`, { method: "POST" }, { DB: d1 });
}

function refundsOf(id: number) {
    return db.select().from(payments).where(eq(payments.subscriptionId, id));
}

async function statusOf(id: number) {
    const row = await db.select().from(subscriptions).where(eq(subscriptions.id, id)).get();
    return row?.status;
}

test("an owner cancels, and the unused days wait to be refunded", async () => {
    const { tenantId, id } = await seedSubscription();
    const res = await cancelAs({ tenantId, role: "OWNER" }, id);
    expect(res.status).toBe(200);
    const { refundCents } = (await res.json()) as { refundCents: number };
    // The clock moves on between the seed and the request, so the last cent may be gone.
    expect([1999, 2000]).toContain(refundCents);
    expect(await statusOf(id)).toBe("cancelled");
    expect(await refundsOf(id)).toMatchObject([
        { kind: "refund", status: "pending", amountCents: refundCents, providerRef: null }
    ]);
});

test("an unpaid invoice stops the cancellation, and nothing is written", async () => {
    const { tenantId, id } = await seedSubscription();
    await db.insert(invoices).values({ subscriptionId: id, amountCents: 500, status: "unpaid" });
    const res = await cancelAs({ tenantId, role: "OWNER" }, id);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "unpaid_invoice" });
    expect(await statusOf(id)).toBe("active");
    expect(await refundsOf(id)).toEqual([]);
});

test("a paid invoice doesn't stop it", async () => {
    const { tenantId, id } = await seedSubscription();
    await db.insert(invoices).values({ subscriptionId: id, amountCents: 500, status: "paid" });
    expect((await cancelAs({ tenantId, role: "OWNER" }, id)).status).toBe(200);
});

test("ten cancellations at once: one succeeds, and one refund is recorded", async () => {
    const { tenantId, id } = await seedSubscription();
    const responses = await Promise.all(
        Array.from({ length: 10 }, () => cancelAs({ tenantId, role: "OWNER" }, id))
    );
    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([200, ...Array(9).fill(409)]);
    expect(await refundsOf(id)).toHaveLength(1);
});

test("the write refuses by itself when the facts changed after they were loaded", async () => {
    const { id } = await seedSubscription();
    expect(await recordCancellation(db, id, 100, new Date())).toBe("recorded");
    expect(await recordCancellation(db, id, 100, new Date())).toBe("already_cancelled");
    expect(await refundsOf(id)).toHaveLength(1);
});

test("with nothing to give back, no refund is recorded", async () => {
    const { id } = await seedSubscription();
    expect(await recordCancellation(db, id, 0, new Date())).toBe("recorded");
    expect(await statusOf(id)).toBe("cancelled");
    expect(await refundsOf(id)).toEqual([]);
});

test("another workspace's subscription doesn't exist for you", async () => {
    const theirs = await seedSubscription();
    const mine = await seedSubscription();
    const res = await cancelAs({ tenantId: mine.tenantId, role: "OWNER" }, theirs.id);
    expect(res.status).toBe(404);
    expect(await statusOf(theirs.id)).toBe("active");
});

test("only an owner may cancel", async () => {
    const { tenantId, id } = await seedSubscription();
    const res = await cancelAs({ tenantId, role: "USER" }, id);
    expect(res.status).toBe(403);
    expect(await statusOf(id)).toBe("active");
});

test("in the real app nobody is signed in yet, so the route is closed", async () => {
    const before = await db.select({ total: count() }).from(payments).get();
    const res = await app.request("/api/subscriptions/1/cancel", { method: "POST" }, { DB: d1 });
    expect(res.status).toBe(401);
    expect(await db.select({ total: count() }).from(payments).get()).toEqual(before);
});

test("an id that isn't a number is refused before the use case", async () => {
    const res = await cancelAs({ tenantId: 1, role: "OWNER" }, "abc");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_input" });
});
