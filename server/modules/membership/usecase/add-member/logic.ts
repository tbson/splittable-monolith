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
    if (!subscriptionActive) return { kind: "refused", error: "subscription_lapsed" };
    if (alreadyMember) return { kind: "refused", error: "already_member" };
    return { kind: "add" };
}
