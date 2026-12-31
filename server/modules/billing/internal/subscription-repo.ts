import { type SQL, sql } from "drizzle-orm";
import { batch, type Db } from "#server/db/client.ts";

type Status = "active" | "cancelled";

const DAY = 24 * 60 * 60 * 1000;

// The small plan, paid for 30 days, for scripts/first-workspace.ts. These are statements to send, not
// queries that run here. `workspaceId` is SQL, because the workspace is made in the same batch.
export function firstSubscriptionStatements(workspaceId: SQL, now: Date): SQL[] {
    const startsAt = now.getTime();
    return [
        sql`
            INSERT INTO plans (name, price_cents, seat_limit) VALUES ('Small', 3000, 5)
            ON CONFLICT (name) DO NOTHING
        `,
        sql`
            INSERT INTO subscriptions (workspace_id, plan_id, status, starts_at, ends_at, paid_cents)
            SELECT ${workspaceId}, id, 'active', ${startsAt}, ${startsAt + 30 * DAY}, 3000
            FROM plans WHERE name = 'Small'
        `
    ];
}

export async function findSubscription(db: Db, workspaceId: number, id: number) {
    const row = await db.get<
        | { id: number; status: Status; startsAt: number; endsAt: number; paidCents: number }
        | undefined
    >(sql`
        SELECT id, status, starts_at AS startsAt, ends_at AS endsAt, paid_cents AS paidCents
        FROM subscriptions
        WHERE id = ${id} AND workspace_id = ${workspaceId}
    `);
    if (!row) return undefined;
    return { ...row, startsAt: new Date(row.startsAt), endsAt: new Date(row.endsAt) };
}

export async function findSubscriptions(db: Db, workspaceId: number) {
    const rows = await db.all<{
        id: number;
        plan: string;
        seatLimit: number;
        status: Status;
        endsAt: number;
    }>(sql`
        SELECT s.id, p.name AS plan, p.seat_limit AS seatLimit, s.status, s.ends_at AS endsAt
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.workspace_id = ${workspaceId}
        ORDER BY s.id DESC
    `);
    return rows.map((row) => ({ ...row, endsAt: new Date(row.endsAt) }));
}

// How many seats the subscription pays for. Undefined: this workspace has no such subscription.
export async function findSeatLimit(db: Db, workspaceId: number, id: number) {
    const row = await db.get<{ seatLimit: number } | undefined>(sql`
        SELECT p.seat_limit AS seatLimit
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        WHERE s.id = ${id} AND s.workspace_id = ${workspaceId}
    `);
    return row?.seatLimit;
}

// What "active" means is Billing's to say: not cancelled, and inside the period that was paid.
export async function isSubscriptionActive(db: Db, workspaceId: number, id: number, now: Date) {
    const row = await db.get(sql`
        SELECT id FROM subscriptions
        WHERE id = ${id} AND workspace_id = ${workspaceId}
          AND status = 'active' AND ends_at > ${now.getTime()}
    `);
    return row !== undefined;
}

export type CancellationOutcome = "cancelled" | "already_cancelled" | "unpaid_invoice";

// Cancels the subscription and records the refund that is still to be paid: both or neither.
// The write checks the rules again, because the facts may have changed since they were loaded.
export async function cancelUnlessUnpaid(
    db: Db,
    id: number,
    refundCents: number,
    now: Date
): Promise<CancellationOutcome> {
    const cancellable = sql`
        id = ${id} AND status = 'active' AND NOT EXISTS (
            SELECT 1 FROM invoices WHERE subscription_id = ${id} AND status = 'unpaid'
        )`;

    // The refund goes first: after the update, the subscription is no longer cancellable.
    const [, cancelled] = await batch(db, [
        sql`
            INSERT INTO payments (subscription_id, kind, amount_cents, status, created_at)
            SELECT id, 'refund', ${refundCents}, 'pending', ${now.getTime()}
            FROM subscriptions
            WHERE ${cancellable} AND ${refundCents} > 0
        `,
        sql`
            UPDATE subscriptions SET status = 'cancelled', cancelled_at = ${now.getTime()}
            WHERE ${cancellable}
            RETURNING id
        `
    ]);
    if (cancelled.length > 0) return "cancelled";

    // Refused. Find out why, for the message only: the refusal itself already happened.
    const current = await db.get<{ status: Status } | undefined>(sql`
        SELECT status FROM subscriptions WHERE id = ${id}
    `);
    if (current?.status === "cancelled") return "already_cancelled";
    return "unpaid_invoice";
}

export async function findUnannouncedCancellations(db: Db, cancelledBefore: Date, limit: number) {
    // The WHERE repeats the partial index's own condition, so that SQLite can use the index.
    return db.all<{ workspaceId: number; subscriptionId: number }>(sql`
        SELECT workspace_id AS workspaceId, id AS subscriptionId
        FROM subscriptions
        WHERE status = 'cancelled' AND cancel_announced_at IS NULL
          AND cancelled_at <= ${cancelledBefore.getTime()}
        ORDER BY cancelled_at
        LIMIT ${limit}
    `);
}

export async function recordCancellationAnnounced(db: Db, id: number, now: Date) {
    await db.run(sql`
        UPDATE subscriptions SET cancel_announced_at = ${now.getTime()} WHERE id = ${id}
    `);
}
