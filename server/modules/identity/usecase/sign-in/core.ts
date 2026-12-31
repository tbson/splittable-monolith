export type Facts = {
    credentialId: number | undefined; // undefined: nobody has this email
    hashOk: boolean;
    member: { id: number; workspaceId: number; lockedAt: Date | null } | undefined;
};

export type Decision =
    | { kind: "invalidCredentials"; error: "invalid_credentials" }
    // The password was right, but this member is locked.
    | { kind: "locked"; credentialId: number; error: "locked" }
    | { kind: "accepted"; credentialId: number; member: { id: number; workspaceId: number } };

// The order is a rule too. "Locked" is told only to someone with the right password: anyone
// else would learn that the account exists.
export function decide({ credentialId, hashOk, member }: Facts): Decision {
    // No such member, or a wrong password: the answer never says which.
    if (credentialId === undefined || !hashOk || !member) {
        return { kind: "invalidCredentials", error: "invalid_credentials" };
    }
    if (member.lockedAt) return { kind: "locked", credentialId, error: "locked" };
    return {
        kind: "accepted",
        credentialId,
        member: { id: member.id, workspaceId: member.workspaceId }
    };
}
