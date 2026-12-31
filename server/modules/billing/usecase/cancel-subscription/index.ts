import type { Context } from "hono";
import { type Db, openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";
import {
    findSubscription,
    recordCancellationUnlessUnpaid
} from "#server/modules/billing/internal/subscription-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { decide } from "./core.ts";
import { present } from "./pres.ts";

export type Input = { id: number };
export type Result =
    | { refundCents: number }
    | ErrOf<"not_found" | "already_cancelled" | "unpaid_invoice">;

// What a test may replace, to step in between the read and the write. Everyone else leaves it out.
const deps = { findSubscription };

export async function cancelSubscription(
    db: Db,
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
            const outcome = await recordCancellationUnlessUnpaid(db, id, decision.refundCents, now);
            if (outcome !== "recorded") return { error: outcome };
            return { refundCents: decision.refundCents };
        }
    }
}

export async function cancelSubscriptionHandler(
    c: Context<AppEnv, string, { out: { param: Input } }>
) {
    const { workspaceId } = c.get("member")!; // owner()
    const input = c.req.valid("param");
    const result = await cancelSubscription(openDb(c.env.DB), workspaceId, input, new Date());
    if (!("error" in result)) await announce(c.env.EVENTS, workspaceId, input.id);
    return present(c, result);
}

// Only makes things start sooner. The cancellation is already saved, so a queue that is down must
// not fail the request: the sweep (announce-cancellations) finds what was missed.
async function announce(
    events: Queue<SubscriptionCancelled>,
    workspaceId: number,
    subscriptionId: number
) {
    try {
        await events.send({ type: "subscription.cancelled", workspaceId, subscriptionId });
    } catch (error) {
        console.error("event not sent", error);
    }
}
