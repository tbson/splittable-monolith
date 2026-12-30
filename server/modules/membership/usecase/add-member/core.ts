import { refusalToGrow } from "#server/modules/membership/shared-logic/growth.ts";

export type Facts = {
    subscriptionActive: boolean;
    alreadyMember: boolean;
};

export type Decision =
    | { kind: "refused"; error: "subscription_lapsed" | "already_member" }
    | { kind: "add" };

// The limit on members isn't here. Two requests can arrive at once, so only the write can hold it
// (insertMember).
export function decide({ subscriptionActive, alreadyMember }: Facts): Decision {
    const refusal = refusalToGrow(subscriptionActive);
    if (refusal) return { kind: "refused", error: refusal };
    if (alreadyMember) return { kind: "refused", error: "already_member" };
    return { kind: "add" };
}
