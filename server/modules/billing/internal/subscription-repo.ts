import { and, asc, desc, eq, gt, isNull, lte, notExists, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { invoices, payments, plans, subscriptions } from "#server/modules/billing/schema/index.ts";

export async function findSubscription(db: Db, workspaceId: number, id: number) {
    return db
        .select({
            id: subscriptions.id,
            status: subscriptions.status,
            startsAt: subscriptions.startsAt,
            endsAt: subscriptions.endsAt,
            paidCents: subscriptions.paidCents
        })
        .from(subscriptions)
        .where(and(eq(subscriptions.id, id), eq(subscriptions.workspaceId, workspaceId)))
        .get();
}

export async function findSubscriptions(db: Db, workspaceId: number) {
    return db
        .select({
            id: subscriptions.id,
            plan: plans.name,
            seatLimit: plans.seatLimit,
            status: subscriptions.status,
            endsAt: subscriptions.endsAt
        })
        .from(subscriptions)
        .innerJoin(plans, eq(plans.id, subscriptions.planId))
        .where(eq(subscriptions.workspaceId, workspaceId))
        .orderBy(desc(subscriptions.id));
}

// How many seats the subscription pays for. Undefined: this workspace has no such subscription.
export async function findSeatLimit(db: Db, workspaceId: number, id: number) {
    const row = await db
        .select({ seatLimit: plans.seatLimit })
        .from(subscriptions)
        .innerJoin(plans, eq(plans.id, subscriptions.planId))
        .where(and(eq(subscriptions.id, id), eq(subscriptions.workspaceId, workspaceId)))
        .get();
    return row?.seatLimit;
}

// What "active" means is Billing's to say: not cancelled, and inside the period that was paid.
export async function isSubscriptionActive(db: Db, workspaceId: number, id: number, now: Date) {
    const row = await db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(
            and(
                eq(subscriptions.id, id),
                eq(subscriptions.workspaceId, workspaceId),
                eq(subscriptions.status, "active"),
                gt(subscriptions.endsAt, now)
            )
        )
        .get();
    return row !== undefined;
}

export type CancellationOutcome= "recorded" | "already_cancelled" | "unpaid_invoice";

// Cancels the subscription and records the refund that is still to be paid: both or neither.
// The write checks the rules again, because the facts may have changed since they were loaded.
export async function recordCancellation(
    db: Db,
    id: number,
    refundCents: number,
    now: Date
): Promise<CancellationOutcome> {
    const unpaid = db
        .select({ id: invoices.id })
        .from(invoices)
        .where(and(eq(invoices.subscriptionId, id), eq(invoices.status, "unpaid")));
    const cancellable = and(
        eq(subscriptions.id, id),
        eq(subscriptions.status, "active"),
        notExists(unpaid)
    );

    // The refund goes first: after the update, the subscription is no longer cancellable.
    const [, cancelled] = await db.batch([
        db.insert(payments).select(
            db
                .select({
                    id: sql<number>`null`.as("id"),
                    subscriptionId: subscriptions.id,
                    kind: sql<"refund">`'refund'`.as("kind"),
                    amountCents: sql<number>`${refundCents}`.as("amount_cents"),
                    status: sql<"pending">`'pending'`.as("status"),
                    providerRef: sql<null>`null`.as("provider_ref"),
                    createdAt: sql<Date>`${now.getTime()}`.as("created_at")
                })
                .from(subscriptions)
                .where(and(cancellable, sql`${refundCents} > 0`))
        ),
        db
            .update(subscriptions)
            .set({ status: "cancelled", cancelledAt: now })
            .where(cancellable)
            .returning({ id: subscriptions.id })
    ]);
    if (cancelled.length > 0) return "recorded";

    // Refused. Find out why, for the message only: the refusal itself already happened.
    const current = await db
        .select({ status: subscriptions.status })
        .from(subscriptions)
        .where(eq(subscriptions.id, id))
        .get();
    if (current?.status === "cancelled") return "already_cancelled";
    return "unpaid_invoice";
}

export async function findUnannouncedCancellations(db: Db, cancelledBefore: Date, limit: number) {
    return db
        .select({ workspaceId: subscriptions.workspaceId, subscriptionId: subscriptions.id })
        .from(subscriptions)
        .where(
            and(
                // Written out, not a parameter: otherwise SQLite can't use the partial index.
                sql`${subscriptions.status} = 'cancelled'`,
                isNull(subscriptions.cancellationAnnouncedAt),
                lte(subscriptions.cancelledAt, cancelledBefore)
            )
        )
        .orderBy(asc(subscriptions.cancelledAt))
        .limit(limit);
}

export async function recordCancellationAnnounced(db: Db, id: number, now: Date) {
    await db
        .update(subscriptions)
        .set({ cancellationAnnouncedAt: now })
        .where(eq(subscriptions.id, id));
}
