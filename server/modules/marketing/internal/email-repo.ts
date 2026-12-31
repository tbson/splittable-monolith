import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

export async function findTemplate(db: Db, key: string) {
    return db.get<{ id: number; subject: string; body: string } | undefined>(sql`
        SELECT id, subject, body FROM email_templates WHERE key = ${key}
    `);
}

// The win-back email's text, for scripts/first-workspace.ts: a statement to send, not a query that
// runs here. A text that is already there stays.
export function winbackTemplateStatement() {
    return sql`
        INSERT INTO email_templates (key, subject, body)
        VALUES ('winback', 'Your subscription has ended',
            'We are sorry to see you go. You are welcome back any time.')
        ON CONFLICT (key) DO NOTHING
    `;
}

type NewEmail = { templateId: number; workspaceId: number; subscriptionId: number };

// The one row for this subscription and template: a new one, or the one already there.
export async function insertEmailOnce(db: Db, email: NewEmail) {
    await db.run(sql`
        INSERT INTO marketing_emails (template_id, workspace_id, subscription_id)
        VALUES (${email.templateId}, ${email.workspaceId}, ${email.subscriptionId})
        ON CONFLICT (subscription_id, template_id) DO NOTHING
    `);
    // The row is there: inserted just above, and nothing deletes it.
    const row = await db.get<{ id: number; sentAt: number | null }>(sql`
        SELECT id, sent_at AS sentAt
        FROM marketing_emails
        WHERE subscription_id = ${email.subscriptionId} AND template_id = ${email.templateId}
    `);
    return { id: row.id, sentAt: row.sentAt === null ? null : new Date(row.sentAt) };
}

export async function recordSent(db: Db, id: number, now: Date) {
    await db.run(sql`UPDATE marketing_emails SET sent_at = ${now.getTime()} WHERE id = ${id}`);
}

export type MarketingEmail = { id: number; subject: string; createdAt: Date; sentAt: Date | null };

// A join is fine here: both tables are Marketing's.
export async function findEmails(db: Db, workspaceId: number): Promise<MarketingEmail[]> {
    const rows = await db.all<{
        id: number;
        subject: string;
        createdAt: number;
        sentAt: number | null;
    }>(sql`
        SELECT e.id, t.subject, e.created_at AS createdAt, e.sent_at AS sentAt
        FROM marketing_emails e
        JOIN email_templates t ON t.id = e.template_id
        WHERE e.workspace_id = ${workspaceId}
        ORDER BY e.id DESC
    `);
    return rows.map((row) => ({
        ...row,
        createdAt: new Date(row.createdAt),
        sentAt: row.sentAt === null ? null : new Date(row.sentAt)
    }));
}
