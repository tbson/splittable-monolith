import { sql } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import type { AppEvent } from "#server/env.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { fakeQueue } from "#server/test/queue.ts";
import { seedWorkspace } from "#server/test/seed.ts";
import { announceCancellationsAction } from "#server/modules/billing/api/action/announcement/announce-cancellations/index.ts";
import { closeAnnouncementAction } from "#server/modules/billing/api/action/announcement/close-announcement/index.ts";
import { cancelSubscription } from "#server/modules/billing/usecase/cancel-subscription/index.ts";

const MINUTE = 60_000;
const d1 = await startTestD1();
const db = openDb(d1);

let workspaces = 0;
async function newWorkspace() {
    workspaces += 1;
    return seedWorkspace(db, `Workspace ${workspaces}`, `owner${workspaces}@example.test`);
}

async function newCancellation(cancelledAt: Date) {
    const { workspaceId, subscriptionId } = await newWorkspace();
    await db.run(sql`
        UPDATE subscriptions SET status = 'cancelled', cancelled_at = ${cancelledAt.getTime()}
        WHERE id = ${subscriptionId}
    `);
    return { workspaceId, subscriptionId };
}

async function sweep(now: Date) {
    const { queue, sent } = fakeQueue();
    await announceCancellationsAction(db, queue, now);
    return sent;
}

test("the sweep announces what nobody finished, oldest first, until it is recorded", async () => {
    const now = new Date();
    await newWorkspace(); // still active
    const newer = await newCancellation(new Date(now.getTime() - 5 * MINUTE));
    const older = await newCancellation(new Date(now.getTime() - 10 * MINUTE));
    await newCancellation(now); // its first message is still on its way

    const type = "subscription.cancelled";
    expect(await sweep(now)).toEqual([{ type, ...older }, { type, ...newer }]);
    // Sending isn't enough: a message can fail for good.
    expect(await sweep(now)).toHaveLength(2);

    await closeAnnouncementAction(db, older.subscriptionId, now);
    expect(await sweep(now)).toEqual([{ type, ...newer }]);
    await closeAnnouncementAction(db, newer.subscriptionId, now);
    expect(await sweep(now)).toEqual([]);
});

test("the use case announces, whoever starts it", async () => {
    const { workspaceId, subscriptionId } = await newWorkspace();
    const { queue, sent } = fakeQueue();
    await cancelSubscription(db, queue, workspaceId, { id: subscriptionId }, new Date());
    expect(sent).toEqual([{ type: "subscription.cancelled", workspaceId, subscriptionId }]);
});

test("a queue that is down doesn't fail the cancellation, and the sweep makes up for it", async () => {
    const { owner, workspaceId, subscriptionId } = await newWorkspace();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = {
        send: async () => {
            throw new Error("the queue is down");
        }
    } as unknown as Queue<AppEvent>;
    const res = await send(d1, "POST", `/api/subscriptions/${subscriptionId}/cancel`, {
        cookie: await cookieOf(owner),
        env: { EVENTS: down }
    });
    expect(res.status).toBe(200);
    expect(errorLog).toHaveBeenCalledOnce();
    const later = new Date(Date.now() + 2 * MINUTE);
    expect(await sweep(later)).toContainEqual({
        type: "subscription.cancelled",
        workspaceId,
        subscriptionId
    });
});

test("a refused cancellation announces nothing", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    const cookie = await cookieOf(owner);
    const { queue, sent } = fakeQueue();
    const path = `/api/subscriptions/${subscriptionId}/cancel`;
    await send(d1, "POST", path, { cookie, env: { EVENTS: queue } });
    expect((await send(d1, "POST", path, { cookie, env: { EVENTS: queue } })).status).toBe(409);
    expect(sent).toHaveLength(1);
});
