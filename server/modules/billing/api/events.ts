// What Billing announces, in its own words: a fact in the past, not an order to anyone.
// It carries ids, not data, because a message may arrive late.
export type SubscriptionCancelled = {
    type: "subscription.cancelled";
    workspaceId: number;
    subscriptionId: number;
};
