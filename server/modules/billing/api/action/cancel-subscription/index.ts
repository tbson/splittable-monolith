import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";
import { cancelSubscription, type Input } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { present } from "./pres.ts";

export async function cancelSubscriptionAction(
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
