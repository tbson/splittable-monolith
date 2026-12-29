import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

// Only while Marketing moves: its rows without their ids, which mean something in one database only.
export type MarketingCopy = {
    campaigns: { key: string; subject: string; body: string }[];
    sends: {
        campaignKey: string;
        workspaceId: number;
        subscriptionId: number;
        sentAt: Date | null;
        createdAt: Date;
    }[];
};

// ponytail: every row, every time. A big table needs a cursor.
export async function exportCopy(db: Db): Promise<MarketingCopy> {
    // The sends first: a campaign is never deleted, so every send read here has its campaign below.
    const sends = await db.all<{
        campaignKey: string;
        workspaceId: number;
        subscriptionId: number;
        sentAt: number | null;
        createdAt: number;
    }>(sql`
        SELECT c.key AS campaignKey, s.workspace_id AS workspaceId,
               s.subscription_id AS subscriptionId, s.sent_at AS sentAt, s.created_at AS createdAt
        FROM campaign_sends s
        JOIN campaigns c ON c.id = s.campaign_id
    `);
    const campaigns = await db.all<{ key: string; subject: string; body: string }>(sql`
        SELECT key, subject, body FROM campaigns
    `);
    return {
        campaigns,
        sends: sends.map((send) => ({
            ...send,
            sentAt: send.sentAt === null ? null : new Date(send.sentAt),
            createdAt: new Date(send.createdAt)
        }))
    };
}

// Safe to repeat, and in both directions: a row only appears, and later gets its `sentAt`. Nothing
// is deleted or edited, so the union of two sides is always right.
export async function importCopy(db: Db, copy: MarketingCopy) {
    for (const { key, subject, body } of copy.campaigns) {
        await db.run(sql`
            INSERT INTO campaigns (key, subject, body) VALUES (${key}, ${subject}, ${body})
            ON CONFLICT (key) DO NOTHING
        `);
    }
    const known = await db.all<{ id: number; key: string }>(sql`SELECT id, key FROM campaigns`);
    const idByKey = new Map(known.map(({ id, key }) => [key, id]));
    for (const { campaignKey, workspaceId, subscriptionId, sentAt, createdAt } of copy.sends) {
        const campaignId = idByKey.get(campaignKey);
        if (!campaignId) throw new Error(`There is no "${campaignKey}" row in campaigns`);
        await db.run(sql`
            INSERT INTO campaign_sends
                (campaign_id, workspace_id, subscription_id, sent_at, created_at)
            VALUES (${campaignId}, ${workspaceId}, ${subscriptionId},
                    ${sentAt?.getTime() ?? null}, ${createdAt.getTime()})
            ON CONFLICT (subscription_id, campaign_id)
                DO UPDATE SET sent_at = coalesce(campaign_sends.sent_at, excluded.sent_at)
        `);
    }
}
