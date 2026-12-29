import { and, desc, eq } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { campaignSends, campaigns } from "#server/modules/marketing/schema/index.ts";

export async function findCampaign(db: Db, key: string) {
    return db
        .select({ id: campaigns.id, subject: campaigns.subject, body: campaigns.body })
        .from(campaigns)
        .where(eq(campaigns.key, key))
        .get();
}

type NewSend = { campaignId: number; workspaceId: number; subscriptionId: number };

// The one row for this subscription and campaign: a new one, or the one already there.
export async function insertSendOnce(db: Db, send: NewSend) {
    await db
        .insert(campaignSends)
        .values(send)
        .onConflictDoNothing({ target: [campaignSends.subscriptionId, campaignSends.campaignId] });
    const row = await db
        .select({ id: campaignSends.id, sentAt: campaignSends.sentAt })
        .from(campaignSends)
        .where(
            and(
                eq(campaignSends.subscriptionId, send.subscriptionId),
                eq(campaignSends.campaignId, send.campaignId)
            )
        )
        .get();
    return row!; // inserted just above, and nothing deletes it
}

export async function recordSent(db: Db, id: number, now: Date) {
    await db.update(campaignSends).set({ sentAt: now }).where(eq(campaignSends.id, id));
}

export type Send = { id: number; subject: string; createdAt: Date; sentAt: Date | null };

// A join is fine here: both tables are Marketing's.
export async function findSends(db: Db, workspaceId: number): Promise<Send[]> {
    return db
        .select({
            id: campaignSends.id,
            subject: campaigns.subject,
            createdAt: campaignSends.createdAt,
            sentAt: campaignSends.sentAt
        })
        .from(campaignSends)
        .innerJoin(campaigns, eq(campaigns.id, campaignSends.campaignId))
        .where(eq(campaignSends.workspaceId, workspaceId))
        .orderBy(desc(campaignSends.id));
}
