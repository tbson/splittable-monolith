import { expect, test } from "vitest";
import { decide } from "./logic.ts";

test("a team may have as many members as its subscription has seats", () => {
    expect(decide({ subscriptionActive: true, seatLimit: 5 })).toEqual({
        kind: "create",
        memberLimit: 5
    });
});

test("a lapsed subscription can't start a team", () => {
    expect(decide({ subscriptionActive: false, seatLimit: 5 })).toEqual({
        kind: "refused",
        error: "subscription_lapsed"
    });
});
