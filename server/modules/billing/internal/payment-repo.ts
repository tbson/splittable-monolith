import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

// ponytail: reads the whole table every 5 minutes. With many payments, add a partial index on the
// pending ones, like subscriptions_unannounced_idx.
export async function findPendingRefunds(db: Db, limit: number) {
    return db.all<{ id: number; amountCents: number }>(sql`
        SELECT id, amount_cents AS amountCents
        FROM payments
        WHERE kind = 'refund' AND status = 'pending'
        ORDER BY id
        LIMIT ${limit}
    `);
}

export async function recordRefundPaid(db: Db, id: number, providerRef: string) {
    await db.run(sql`
        UPDATE payments SET status = 'done', provider_ref = ${providerRef}
        WHERE id = ${id} AND status = 'pending'
    `);
}
