import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

// Only while Marketing moves: its rows without their ids, which mean something in one database only.
export type MarketingCopy = {
    templates: { key: string; subject: string; body: string }[];
    emails: {
        templateKey: string;
        workspaceId: number;
        subscriptionId: number;
        sentAt: Date | null;
        createdAt: Date;
    }[];
};

// ponytail: every row, every time. A big table needs a cursor.
export async function exportCopy(db: Db): Promise<MarketingCopy> {
    // The emails first: a template is never deleted, so every email read here has its template below.
    const emails = await db.all<{
        templateKey: string;
        workspaceId: number;
        subscriptionId: number;
        sentAt: number | null;
        createdAt: number;
    }>(sql`
        SELECT t.key AS templateKey, e.workspace_id AS workspaceId,
               e.subscription_id AS subscriptionId, e.sent_at AS sentAt, e.created_at AS createdAt
        FROM marketing_emails e
        JOIN email_templates t ON t.id = e.template_id
    `);
    const templates = await db.all<{ key: string; subject: string; body: string }>(sql`
        SELECT key, subject, body FROM email_templates
    `);
    return {
        templates,
        emails: emails.map((email) => ({
            ...email,
            sentAt: email.sentAt === null ? null : new Date(email.sentAt),
            createdAt: new Date(email.createdAt)
        }))
    };
}

// Safe to repeat, and in both directions: a row only appears, and later gets its `sentAt`. Nothing
// is deleted or edited, so the union of two sides is always right.
export async function importCopy(db: Db, copy: MarketingCopy) {
    for (const { key, subject, body } of copy.templates) {
        await db.run(sql`
            INSERT INTO email_templates (key, subject, body) VALUES (${key}, ${subject}, ${body})
            ON CONFLICT (key) DO NOTHING
        `);
    }
    const known = await db.all<{ id: number; key: string }>(sql`SELECT id, key FROM email_templates`);
    const idByKey = new Map(known.map(({ id, key }) => [key, id]));
    for (const { templateKey, workspaceId, subscriptionId, sentAt, createdAt } of copy.emails) {
        const templateId = idByKey.get(templateKey);
        if (!templateId) throw new Error(`There is no "${templateKey}" row in email_templates`);
        await db.run(sql`
            INSERT INTO marketing_emails
                (template_id, workspace_id, subscription_id, sent_at, created_at)
            VALUES (${templateId}, ${workspaceId}, ${subscriptionId},
                    ${sentAt?.getTime() ?? null}, ${createdAt.getTime()})
            ON CONFLICT (subscription_id, template_id)
                DO UPDATE SET sent_at = coalesce(marketing_emails.sent_at, excluded.sent_at)
        `);
    }
}
