import { and, eq, gt, gte, not, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { passwordCredentials, users } from "#server/modules/identity/schema/index.ts";

export async function findCredentialByEmail(db: Db, email: string) {
    return db
        .select({
            id: passwordCredentials.id,
            userId: passwordCredentials.userId,
            passwordHash: passwordCredentials.passwordHash
        })
        .from(passwordCredentials)
        .innerJoin(users, eq(users.id, passwordCredentials.userId))
        .where(eq(users.email, email))
        .get();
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
    const lockedOut = and(
        gte(passwordCredentials.failedCount, maxFailures),
        gt(passwordCredentials.lastFailedAt, new Date(now.getTime() - lockoutMs))
    )!;
    const recorded = await db
        .update(passwordCredentials)
        .set({ failedCount: sql`${passwordCredentials.failedCount} + 1`, lastFailedAt: now })
        .where(and(eq(passwordCredentials.id, id), not(lockedOut)))
        .returning({ id: passwordCredentials.id });
    if (recorded.length > 0) return { kind: "recorded" };

    // An attempt during the lock isn't recorded, so the last failure is the one that started it.
    const credential = await db
        .select({ lastFailedAt: passwordCredentials.lastFailedAt })
        .from(passwordCredentials)
        .where(eq(passwordCredentials.id, id))
        .get();
    const lockedAt = credential?.lastFailedAt ?? now;
    return { kind: "lockedOut", unlocksAt: new Date(lockedAt.getTime() + lockoutMs) };
}

export async function recordSuccess(db: Db, id: number) {
    await db
        .update(passwordCredentials)
        .set({ failedCount: 0, lastFailedAt: null })
        .where(eq(passwordCredentials.id, id));
}
