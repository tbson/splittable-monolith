import { and, eq } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { campaignSends } from "#server/modules/marketing/schema/index.ts";

// The one row for this subscription's win-back email: a new one, or the one already there.
export async function insertWinbackOnce(db: Db, subscriptionId: number) {
    await db
        .insert(campaignSends)
        .values({ campaign: "winback", subscriptionId })
        .onConflictDoNothing({ target: [campaignSends.subscriptionId, campaignSends.campaign] });
    const row = await db
        .select({ id: campaignSends.id, sentAt: campaignSends.sentAt })
        .from(campaignSends)
        .where(
            and(
                eq(campaignSends.subscriptionId, subscriptionId),
                eq(campaignSends.campaign, "winback")
            )
        )
        .get();
    return row!; // inserted just above, and nothing deletes it
}

export async function recordSent(db: Db, id: number, now: Date) {
    await db.update(campaignSends).set({ sentAt: now }).where(eq(campaignSends.id, id));
}
