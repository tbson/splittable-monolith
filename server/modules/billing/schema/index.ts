import { sql } from "drizzle-orm";
import {
    check,
    index,
    integer,
    sqliteTable,
    text,
    uniqueIndex
} from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";
import { workspaces } from "#server/modules/identity/schema/index.ts";

// Money is in cents. Nothing here cascades: a record of money never disappears because
// something else was deleted.

export const plans = sqliteTable("plans", {
    id: id(),
    name: text("name").notNull().unique(),
    priceCents: integer("price_cents").notNull(),
    seatLimit: integer("seat_limit").notNull(),
    createdAt: createdAt()
});

export const subscriptions = sqliteTable(
    "subscriptions",
    {
        id: id(),
        workspaceId: integer("workspace_id")
            .notNull()
            .references(() => workspaces.id, { onDelete: "restrict" }),
        planId: integer("plan_id")
            .notNull()
            .references(() => plans.id, { onDelete: "restrict" }),
        status: text("status", { enum: ["active", "cancelled"] }).notNull(),
        // The paid period, and what was paid for it.
        startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
        endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
        paidCents: integer("paid_cents").notNull(),
        cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" }),
        // When everyone who listens had dealt with the cancellation. Empty on a cancelled
        // subscription means "still to be announced", so this row is the outbox.
        cancellationAnnouncedAt: integer("cancellation_announced_at", { mode: "timestamp_ms" }),
        createdAt: createdAt()
    },
    (t) => [
        index("subscriptions_workspace_idx").on(t.workspaceId),
        // Holds only the rows that the sweep looks for, so it is nearly always empty.
        index("subscriptions_unannounced_idx")
            .on(t.cancelledAt)
            .where(sql`${t.status} = 'cancelled' and ${t.cancellationAnnouncedAt} is null`),
        check("subscriptions_status_check", sql`${t.status} in ('active', 'cancelled')`),
        check("subscriptions_period_check", sql`${t.endsAt} > ${t.startsAt}`),
        check("subscriptions_paid_check", sql`${t.paidCents} >= 0`),
        // The two columns can't tell different stories.
        check(
            "subscriptions_cancelled_check",
            sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)`
        )
    ]
);

export const invoices = sqliteTable(
    "invoices",
    {
        id: id(),
        subscriptionId: integer("subscription_id")
            .notNull()
            .references(() => subscriptions.id, { onDelete: "restrict" }),
        amountCents: integer("amount_cents").notNull(),
        status: text("status", { enum: ["unpaid", "paid"] }).notNull(),
        createdAt: createdAt()
    },
    (t) => [
        index("invoices_subscription_idx").on(t.subscriptionId),
        check("invoices_status_check", sql`${t.status} in ('unpaid', 'paid')`),
        check("invoices_amount_check", sql`${t.amountCents} > 0`)
    ]
);

// Money that moves through the payment provider. A row is written before the provider is
// called, so `pending` means "still to be done".
export const payments = sqliteTable(
    "payments",
    {
        id: id(),
        subscriptionId: integer("subscription_id")
            .notNull()
            .references(() => subscriptions.id, { onDelete: "restrict" }),
        kind: text("kind", { enum: ["charge", "refund"] }).notNull(),
        amountCents: integer("amount_cents").notNull(),
        status: text("status", { enum: ["pending", "done", "failed"] }).notNull(),
        // The provider's own id for it, once it has one.
        providerRef: text("provider_ref").unique(),
        createdAt: createdAt()
    },
    (t) => [
        index("payments_subscription_idx").on(t.subscriptionId),
        // A subscription is refunded at most once.
        uniqueIndex("payments_refund_key")
            .on(t.subscriptionId)
            .where(sql`${t.kind} = 'refund'`),
        check("payments_kind_check", sql`${t.kind} in ('charge', 'refund')`),
        check("payments_status_check", sql`${t.status} in ('pending', 'done', 'failed')`),
        check("payments_amount_check", sql`${t.amountCents} > 0`)
    ]
);
