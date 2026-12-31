import type { Db } from "#server/db/client.ts";
import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";
import { announce } from "#server/modules/billing/internal/announcement.ts";
import {
    findSubscription,
    cancelUnlessUnpaid
} from "#server/modules/billing/internal/subscription-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { decide } from "./core.ts";

export type Input = { id: number };
export type Result =
    | { refundCents: number }
    | ErrOf<"not_found" | "already_cancelled" | "unpaid_invoice">;

// What a test may replace, to step in between the read and the write. Everyone else leaves it out.
const deps = { findSubscription };

export async function cancelSubscription(
    db: Db,
    events: Queue<SubscriptionCancelled>,
    workspaceId: number,
    { id }: Input,
    now: Date,
    { findSubscription } = deps
): Promise<Result> {
    const subscription = await findSubscription(db, workspaceId, id);
    if (!subscription) return { error: "not_found" };

    const decision = decide({ subscription, now });

    switch (decision.kind) {
        case "refused":
            return { error: decision.error };
        case "cancel": {
            const outcome = await cancelUnlessUnpaid(db, id, decision.refundCents, now);
            if (outcome !== "cancelled") return { error: outcome };
            await announce(events, { workspaceId, subscriptionId: id });
            return { refundCents: decision.refundCents };
        }
    }
}
