import type { Db } from "#server/db/client.ts";
import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";
import { findUnannouncedCancellations } from "#server/modules/billing/internal/subscription-repo.ts";

// Newer ones have a message on its way already.
const WAIT_MS = 60_000;
// The most that a queue takes in one call.
// ponytail: the oldest come first, so 100 that always fail would hide the rest. If that ever
// happens, move a failed one to the back of the line.
const MAX_MESSAGES = 100;

// The safety net. Whatever the first message didn't get done is announced again, until it is.
export async function announceCancellationsAction(
    db: Db,
    events: Queue<SubscriptionCancelled>,
    now: Date
) {
    const cancelledBefore = new Date(now.getTime() - WAIT_MS);
    const found = await findUnannouncedCancellations(db, cancelledBefore, MAX_MESSAGES);
    if (found.length === 0) return;
    await events.sendBatch(
        found.map((ids) => ({ body: { type: "subscription.cancelled", ...ids } }))
    );
}
