import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";
import { subscriptions } from "#server/modules/billing/schema/index.ts";
import { workspaces } from "#server/modules/identity/schema/index.ts";

// What we say to customers, and when. The wording is data, so changing it needs no deploy.
export const campaigns = sqliteTable("campaigns", {
    id: id(),
    // How the code finds the campaign it needs.
    key: text("key").notNull().unique(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt()
});

// One row per email that a campaign owes. It is written before the email goes out, so a row
// without `sentAt` means "still to be sent".
export const campaignSends = sqliteTable(
    "campaign_sends",
    {
        id: id(),
        // The record of what was sent stays, so its campaign can't be deleted.
        campaignId: integer("campaign_id")
            .notNull()
            .references(() => campaigns.id, { onDelete: "restrict" }),
        // Other modules' rows: they can't be deleted while a send points at them. The subscription
        // already knows its workspace, but only Billing may look there.
        workspaceId: integer("workspace_id")
            .notNull()
            .references(() => workspaces.id, { onDelete: "restrict" }),
        subscriptionId: integer("subscription_id")
            .notNull()
            .references(() => subscriptions.id, { onDelete: "restrict" }),
        sentAt: integer("sent_at", { mode: "timestamp_ms" }),
        createdAt: createdAt()
    },
    (t) => [
        // The same event may arrive twice. The second one finds this row.
        unique("campaign_sends_subscription_id_campaign_id_key").on(t.subscriptionId, t.campaignId),
        index("campaign_sends_workspace_idx").on(t.workspaceId),
        index("campaign_sends_campaign_idx").on(t.campaignId)
    ]
);
