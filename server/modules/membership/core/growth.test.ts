import { expect, test } from "vitest";
import { refusalToGrow } from "./growth.ts";

test("only a team with an active subscription grows", () => {
    expect(refusalToGrow(true)).toBeNull();
    expect(refusalToGrow(false)).toBe("subscription_lapsed");
});
