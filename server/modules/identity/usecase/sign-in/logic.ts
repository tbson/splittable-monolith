export type Facts = {
    credentialId: number | undefined; // undefined: nobody has this email
    hashOk: boolean;
    member: { id: number; workspaceId: number; lockedAt: Date | null } | undefined;
};

export type Decision =
    | { kind: "wrongPassword"; error: "invalid_credentials" }
    // The password was right, so the run of failures ends, but this person can't come in.
    | { kind: "refused"; credentialId: number; error: "no_workspace" | "locked" }
    | { kind: "accepted"; credentialId: number; member: { id: number; workspaceId: number } };

// The order is a rule too. "Locked" is told only to someone with the right password: anyone
// else would learn that the account exists.
export function decide({ credentialId, hashOk, member }: Facts): Decision {
    // An unknown email answers like a wrong password.
    if (credentialId === undefined || !hashOk) {
        return { kind: "wrongPassword", error: "invalid_credentials" };
    }
    if (!member) return { kind: "refused", credentialId, error: "no_workspace" };
    if (member.lockedAt) return { kind: "refused", credentialId, error: "locked" };
    return {
        kind: "accepted",
        credentialId,
        member: { id: member.id, workspaceId: member.workspaceId }
    };
}
