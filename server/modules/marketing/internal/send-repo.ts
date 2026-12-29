import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

export async function findCampaign(db: Db, key: string) {
    return db.get<{ id: number; subject: string; body: string } | undefined>(sql`
        SELECT id, subject, body FROM campaigns WHERE key = ${key}
    `);
}

type NewSend = { campaignId: number; workspaceId: number; subscriptionId: number };

// The one row for this subscription and campaign: a new one, or the one already there.
export async function insertSendOnce(db: Db, send: NewSend) {
    await db.run(sql`
        INSERT INTO campaign_sends (campaign_id, workspace_id, subscription_id)
        VALUES (${send.campaignId}, ${send.workspaceId}, ${send.subscriptionId})
        ON CONFLICT (subscription_id, campaign_id) DO NOTHING
    `);
    // The row is there: inserted just above, and nothing deletes it.
    const row = await db.get<{ id: number; sentAt: number | null }>(sql`
        SELECT id, sent_at AS sentAt
        FROM campaign_sends
        WHERE subscription_id = ${send.subscriptionId} AND campaign_id = ${send.campaignId}
    `);
    return { id: row.id, sentAt: row.sentAt === null ? null : new Date(row.sentAt) };
}

export async function recordSent(db: Db, id: number, now: Date) {
    await db.run(sql`UPDATE campaign_sends SET sent_at = ${now.getTime()} WHERE id = ${id}`);
}

export type Send = { id: number; subject: string; createdAt: Date; sentAt: Date | null };

// A join is fine here: both tables are Marketing's.
export async function findSends(db: Db, workspaceId: number): Promise<Send[]> {
    const rows = await db.all<{
        id: number;
        subject: string;
        createdAt: number;
        sentAt: number | null;
    }>(sql`
        SELECT s.id, c.subject, s.created_at AS createdAt, s.sent_at AS sentAt
        FROM campaign_sends s
        JOIN campaigns c ON c.id = s.campaign_id
        WHERE s.workspace_id = ${workspaceId}
        ORDER BY s.id DESC
    `);
    return rows.map((row) => ({
        ...row,
        createdAt: new Date(row.createdAt),
        sentAt: row.sentAt === null ? null : new Date(row.sentAt)
    }));
}
