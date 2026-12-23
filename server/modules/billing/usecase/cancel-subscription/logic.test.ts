import { expect, test } from "vitest";
import { decide } from "./logic.ts";

const subscription = {
    status: "active" as const,
    startsAt: new Date("2026-04-01T00:00:00Z"),
    endsAt: new Date("2026-05-01T00:00:00Z"), // 30 days
    paidCents: 3000
};

test("the unused days are refunded", () => {
    const now = new Date("2026-04-11T00:00:00Z"); // 10 days used, 20 left
    expect(decide({ subscription, now })).toEqual({ kind: "cancel", refundCents: 2000 });
});

test("a part of a cent is never refunded", () => {
    const now = new Date("2026-04-11T00:00:00Z");
    expect(decide({ subscription: { ...subscription, paidCents: 1000 }, now })).toEqual({
        kind: "cancel",
        refundCents: 666
    });
});

test("nothing is refunded after the period has ended", () => {
    const now = new Date("2026-05-02T00:00:00Z");
    expect(decide({ subscription, now })).toEqual({ kind: "cancel", refundCents: 0 });
});

test("a period that hasn't started is refunded in full, never more", () => {
    const now = new Date("2026-03-01T00:00:00Z");
    expect(decide({ subscription, now })).toEqual({ kind: "cancel", refundCents: 3000 });
});

test("a cancelled subscription can't be cancelled again", () => {
    const now = new Date("2026-04-11T00:00:00Z");
    expect(decide({ subscription: { ...subscription, status: "cancelled" }, now })).toEqual({
        kind: "refused",
        error: "already_cancelled"
    });
});
