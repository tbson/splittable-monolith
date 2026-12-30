import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";

// One row per kind of email. The wording is data, so changing it needs no deploy.
export const emailTemplates = sqliteTable("email_templates", {
    id: id(),
    // How the code finds the template it needs.
    key: text("key").notNull().unique(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt()
});

// One row per email that we owe a customer. It is written before the email goes out, so a row
// without `sentAt` means "still to be sent".
export const marketingEmails = sqliteTable(
    "marketing_emails",
    {
        id: id(),
        // The record of what was sent stays, so its template can't be deleted.
        templateId: integer("template_id")
            .notNull()
            .references(() => emailTemplates.id, { onDelete: "restrict" }),
        // Other modules' rows, as plain numbers: they may be in another database.
        workspaceId: integer("workspace_id").notNull(),
        subscriptionId: integer("subscription_id").notNull(),
        sentAt: integer("sent_at", { mode: "timestamp_ms" }),
        createdAt: createdAt()
    },
    (t) => [
        // The same event may arrive twice. The second one finds this row.
        unique("marketing_emails_subscription_id_template_id_key").on(t.subscriptionId, t.templateId),
        index("marketing_emails_workspace_idx").on(t.workspaceId),
        index("marketing_emails_template_idx").on(t.templateId)
    ]
);
