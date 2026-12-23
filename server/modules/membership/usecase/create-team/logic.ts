export type Facts = {
    subscriptionActive: boolean;
    seatLimit: number;
};

export type Decision =
    | { kind: "refused"; error: "subscription_lapsed" }
    | { kind: "create"; memberLimit: number };

export function decide({ subscriptionActive, seatLimit }: Facts): Decision {
    // Only paying teams grow, and a new team is the first step of growing.
    if (!subscriptionActive) return { kind: "refused", error: "subscription_lapsed" };
    // A seat is what Billing sells. Here it is a place for one member.
    return { kind: "create", memberLimit: seatLimit };
}
