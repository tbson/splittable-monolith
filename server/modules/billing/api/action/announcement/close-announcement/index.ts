import type { Db } from "#server/db/client.ts";
import { recordCancellationAnnounced } from "#server/modules/billing/internal/subscription-repo.ts";

// Every listener has handled this cancellation, so announceCancellationsAction stops repeating it.
export async function closeAnnouncementAction(db: Db, subscriptionId: number, now: Date) {
    await recordCancellationAnnounced(db, subscriptionId, now);
}
