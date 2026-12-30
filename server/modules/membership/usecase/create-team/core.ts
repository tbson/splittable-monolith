import { refusalToGrow } from "#server/modules/membership/shared-logic/growth.ts";

export type Facts = {
    subscriptionActive: boolean;
    seatLimit: number;
};

export type Decision =
    | { kind: "refused"; error: "subscription_lapsed" }
    | { kind: "create"; memberLimit: number };

export function decide({ subscriptionActive, seatLimit }: Facts): Decision {
    // A new team is the first step of growing.
    const refusal = refusalToGrow(subscriptionActive);
    if (refusal) return { kind: "refused", error: refusal };
    // A seat is what Billing sells. Here it is a place for one member.
    return { kind: "create", memberLimit: seatLimit };
}
