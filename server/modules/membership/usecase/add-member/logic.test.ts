import { expect, test } from "vitest";
import { decide } from "./logic.ts";

test("a person who isn't in the team yet is added", () => {
    expect(decide({ subscriptionActive: true, alreadyMember: false })).toEqual({ kind: "add" });
});

test("a lapsed subscription refuses a new member", () => {
    expect(decide({ subscriptionActive: false, alreadyMember: false })).toEqual({
        kind: "refused",
        error: "subscription_lapsed"
    });
});

test("nobody is in a team twice", () => {
    expect(decide({ subscriptionActive: true, alreadyMember: true })).toEqual({
        kind: "refused",
        error: "already_member"
    });
});
