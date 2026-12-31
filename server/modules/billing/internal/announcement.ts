import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";

// Tells the other modules at once. It only makes things start sooner: the cancellation is already
// saved, so a queue that is down must not fail it. The sweep (announce-cancellations) finds what
// was missed.
export async function announce(
    events: Queue<SubscriptionCancelled>,
    cancelled: { workspaceId: number; subscriptionId: number }
) {
    try {
        await events.send({ type: "subscription.cancelled", ...cancelled });
    } catch (error) {
        console.error("event not sent", error);
    }
}
