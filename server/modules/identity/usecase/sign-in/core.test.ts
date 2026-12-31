import { expect, test } from "vitest";
import { decide } from "./core.ts";

const member = { id: 7, workspaceId: 3, lockedAt: null };
const lockedMember = { ...member, lockedAt: new Date("2026-01-01T00:00:00Z") };
const invalidCredentials = { kind: "invalidCredentials", error: "invalid_credentials" };

test("the right password gets in", () => {
    expect(decide({ credentialId: 1, hashOk: true, member })).toEqual({
        kind: "accepted",
        credentialId: 1,
        member: { id: 7, workspaceId: 3 }
    });
});

test("an unknown email answers like a wrong password", () => {
    const unknown = decide({ credentialId: undefined, hashOk: false, member: undefined });
    expect(unknown).toEqual(invalidCredentials);
    expect(decide({ credentialId: 1, hashOk: false, member })).toEqual(invalidCredentials);
});

test("a wrong password on a locked member says invalid credentials, not locked", () => {
    const decision = decide({ credentialId: 1, hashOk: false, member: lockedMember });
    expect(decision).toEqual(invalidCredentials);
});

test("a locked member with the right password is told so", () => {
    expect(decide({ credentialId: 1, hashOk: true, member: lockedMember })).toEqual({
        kind: "locked",
        credentialId: 1,
        error: "locked"
    });
});

test("a person with no workspace answers like a wrong password", () => {
    const decision = decide({ credentialId: 1, hashOk: true, member: undefined });
    expect(decision).toEqual(invalidCredentials);
});
