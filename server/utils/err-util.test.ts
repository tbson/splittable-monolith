import { expect, test } from "vitest";
import { ErrUtil } from "./err-util.ts";

test("a message has the error's data in it", () => {
    expect(ErrUtil.message({ error: "not_found" })).toBe("What you're looking for doesn't exist.");
    expect(ErrUtil.message({ error: "team_full", params: { limit: 5 } })).toBe(
        "This team already has 5 members."
    );
});

test("a code this page doesn't know, or one without its data, gets the general message", () => {
    const general = ErrUtil.message({ error: "internal" });
    expect(ErrUtil.message({ error: "from_a_newer_server" })).toBe(general);
    expect(ErrUtil.message({ error: "toString" })).toBe(general);
    expect(ErrUtil.message({ error: "team_full" })).toBe(general);
});
