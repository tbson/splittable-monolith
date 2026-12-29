import { and, asc, eq } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { payments } from "#server/modules/billing/schema/index.ts";

// ponytail: reads the whole table every 5 minutes. With many payments, add a partial index on the
// pending ones, like subscriptions_unannounced_idx.
export async function findPendingRefunds(db: Db, limit: number) {
    return db
        .select({ id: payments.id, amountCents: payments.amountCents })
        .from(payments)
        .where(and(eq(payments.kind, "refund"), eq(payments.status, "pending")))
        .orderBy(asc(payments.id))
        .limit(limit);
}

export async function recordRefundPaid(db: Db, id: number, providerRef: string) {
    await db
        .update(payments)
        .set({ status: "done", providerRef })
        .where(and(eq(payments.id, id), eq(payments.status, "pending")));
}
