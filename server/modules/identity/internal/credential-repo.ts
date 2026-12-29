import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

export async function findCredentialByEmail(db: Db, email: string) {
    return db.get<{ id: number; userId: number; passwordHash: string } | undefined>(sql`
        SELECT c.id, c.user_id AS userId, c.password_hash AS passwordHash
        FROM password_credentials c
        JOIN users u ON u.id = c.user_id
        WHERE u.email = ${email}
    `);
}

type FailureOutcome = { kind: "recorded" } | { kind: "lockedOut"; unlocksAt: Date };

// Counts this attempt as failed before the password is checked. recordSuccess takes it back.
// One statement checks the counter and raises it, so guesses sent at the same moment queue up,
// and each uses one of the allowed attempts. Read, decide, write would let them all through.
export async function recordFailure(
    db: Db,
    id: number,
    now: Date,
    maxFailures: number,
    lockoutMs: number
): Promise<FailureOutcome> {
    const lockStart = now.getTime() - lockoutMs;
    const recorded = await db.all(sql`
        UPDATE password_credentials
        SET failed_count = failed_count + 1, last_failed_at = ${now.getTime()}
        WHERE id = ${id}
          AND NOT (failed_count >= ${maxFailures} AND last_failed_at > ${lockStart})
        RETURNING id
    `);
    if (recorded.length > 0) return { kind: "recorded" };

    // An attempt during the lock isn't recorded, so the last failure is the one that started it.
    const credential = await db.get<{ lastFailedAt: number | null } | undefined>(sql`
        SELECT last_failed_at AS lastFailedAt FROM password_credentials WHERE id = ${id}
    `);
    const lockedAt = credential?.lastFailedAt ?? now.getTime();
    return { kind: "lockedOut", unlocksAt: new Date(lockedAt + lockoutMs) };
}

export async function recordSuccess(db: Db, id: number) {
    await db.run(sql`
        UPDATE password_credentials SET failed_count = 0, last_failed_at = NULL WHERE id = ${id}
    `);
}
