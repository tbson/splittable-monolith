import { eq, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { campaignSends, campaigns } from "#server/modules/marketing/schema/index.ts";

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
    const [campaignRows, sendRows] = await db.batch([
        db
            .select({ key: campaigns.key, subject: campaigns.subject, body: campaigns.body })
            .from(campaigns),
        db
            .select({
                campaignKey: campaigns.key,
                workspaceId: campaignSends.workspaceId,
                subscriptionId: campaignSends.subscriptionId,
                sentAt: campaignSends.sentAt,
                createdAt: campaignSends.createdAt
            })
            .from(campaignSends)
            .innerJoin(campaigns, eq(campaigns.id, campaignSends.campaignId))
    ]);
    return { campaigns: campaignRows, sends: sendRows };
}

// Safe to repeat, and in both directions: a row only appears, and later gets its `sentAt`. Nothing
// is deleted or edited, so the union of two sides is always right.
export async function importCopy(db: Db, copy: MarketingCopy) {
    for (const campaign of copy.campaigns) {
        await db.insert(campaigns).values(campaign).onConflictDoNothing({ target: campaigns.key });
    }
    const known = await db.select({ id: campaigns.id, key: campaigns.key }).from(campaigns);
    const idByKey = new Map(known.map(({ id, key }) => [key, id]));
    for (const { campaignKey, ...send } of copy.sends) {
        const campaignId = idByKey.get(campaignKey);
        if (!campaignId) throw new Error(`There is no "${campaignKey}" row in campaigns`);
        await db
            .insert(campaignSends)
            .values({ ...send, campaignId })
            .onConflictDoUpdate({
                target: [campaignSends.subscriptionId, campaignSends.campaignId],
                set: { sentAt: sql`coalesce(${campaignSends.sentAt}, excluded.sent_at)` }
            });
    }
}
