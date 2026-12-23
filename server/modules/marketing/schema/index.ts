import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";
import { subscriptions } from "#server/modules/billing/schema/index.ts";

// One row per email that a campaign owes. It is written before the email goes out, so a row
// without `sentAt` means "still to be sent".
export const campaignSends = sqliteTable(
    "campaign_sends",
    {
        id: id(),
        campaign: text("campaign", { enum: ["winback"] }).notNull(),
        // Billing's row: it can't be deleted while a send points at it.
        subscriptionId: integer("subscription_id")
            .notNull()
            .references(() => subscriptions.id, { onDelete: "restrict" }),
        sentAt: integer("sent_at", { mode: "timestamp_ms" }),
        createdAt: createdAt()
    },
    (t) => [
        // The same event may arrive twice. The second one finds this row.
        unique("campaign_sends_subscription_id_campaign_key").on(t.subscriptionId, t.campaign),
        check("campaign_sends_campaign_check", sql`${t.campaign} in ('winback')`)
    ]
);
