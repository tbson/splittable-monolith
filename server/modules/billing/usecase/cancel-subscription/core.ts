export type Facts = {
    subscription: {
        status: "active" | "cancelled";
        startsAt: Date;
        endsAt: Date;
        paidCents: number;
    };
    now: Date;
};

export type Decision =
    | { kind: "refused"; error: "already_cancelled" }
    | { kind: "cancel"; refundCents: number };

export function decide({ subscription, now }: Facts): Decision {
    if (subscription.status === "cancelled") {
        return { kind: "refused", error: "already_cancelled" };
    }
    // People pay only for what they use: the unused part of the period goes back.
    const { startsAt, endsAt, paidCents } = subscription;
    const total = endsAt.getTime() - startsAt.getTime();
    const left = endsAt.getTime() - now.getTime();
    // Between nothing and everything: the period may be over, or not have started yet.
    const unused = Math.min(Math.max(left, 0), total);
    return { kind: "cancel", refundCents: Math.floor((paidCents * unused) / total) };
}
