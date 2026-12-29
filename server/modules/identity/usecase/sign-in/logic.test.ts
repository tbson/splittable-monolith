import { expect, test } from "vitest";
import { decide } from "./logic.ts";

const member = { id: 7, workspaceId: 3, lockedAt: null };
const lockedMember = { ...member, lockedAt: new Date("2026-01-01T00:00:00Z") };
const wrongPassword = { kind: "wrongPassword", error: "invalid_credentials" };

test("the right password gets in", () => {
    expect(decide({ credentialId: 1, hashOk: true, member })).toEqual({
        kind: "accepted",
        credentialId: 1,
        member: { id: 7, workspaceId: 3 }
    });
});

test("an unknown email answers like a wrong password", () => {
    const unknown = decide({ credentialId: undefined, hashOk: false, member: undefined });
    expect(unknown).toEqual(wrongPassword);
    expect(decide({ credentialId: 1, hashOk: false, member })).toEqual(wrongPassword);
});

test("a wrong password on a locked member says invalid credentials, not locked", () => {
    const decision = decide({ credentialId: 1, hashOk: false, member: lockedMember });
    expect(decision).toEqual(wrongPassword);
});

test("a locked member with the right password is told so", () => {
    expect(decide({ credentialId: 1, hashOk: true, member: lockedMember })).toEqual({
        kind: "refused",
        credentialId: 1,
        error: "locked"
    });
});

test("a person with no workspace is refused", () => {
    expect(decide({ credentialId: 1, hashOk: true, member: undefined })).toEqual({
        kind: "refused",
        credentialId: 1,
        error: "no_workspace"
    });
});
