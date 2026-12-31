import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

const QUIET_MS = 24 * 60 * 60 * 1000;

type FailureOutcome = { kind: "recorded" } | { kind: "lockedOut"; unlocksAt: Date };

// Counts this attempt as failed before the password is checked. recordRightPassword takes it back.
// It counts the email that was typed, with or without an account, so the wait gives nothing away.
// It counts each address apart, so a stranger can't make a person wait by typing their email.
// One statement checks the counter and raises it, so guesses sent at the same moment queue up,
// and each uses one of the allowed attempts. Read, decide, write would let them all through.
export async function recordFailureInAdvance(
    db: Db,
    email: string,
    ip: string,
    now: Date,
    maxFailures: number,
    lockoutMs: number
): Promise<FailureOutcome> {
    const nowMs = now.getTime();
    const lockStart = nowMs - lockoutMs;
    const recorded = await db.all(sql`
        INSERT INTO sign_in_failures (email, ip, failed_count, last_failed_at)
        VALUES (${email}, ${ip}, 1, ${nowMs})
        ON CONFLICT (email, ip) DO UPDATE
        SET failed_count = failed_count + 1, last_failed_at = ${nowMs}
        WHERE failed_count < ${maxFailures} OR last_failed_at <= ${lockStart}
        RETURNING id
    `);
    if (recorded.length > 0) return { kind: "recorded" };

    // An attempt during the lock isn't recorded, so the last failure is the one that started it.
    const failure = await db.get<{ lastFailedAt: number } | undefined>(sql`
        SELECT last_failed_at AS lastFailedAt FROM sign_in_failures
        WHERE email = ${email} AND ip = ${ip}
    `);
    const lockedAt = failure?.lastFailedAt ?? nowMs;
    return { kind: "lockedOut", unlocksAt: new Date(lockedAt + lockoutMs) };
}

// Only for this address: a stranger elsewhere gets no new tries from it.
export async function recordRightPassword(db: Db, email: string, ip: string) {
    await db.run(sql`DELETE FROM sign_in_failures WHERE email = ${email} AND ip = ${ip}`);
}

// With or without an account: a difference here would say which emails have one.
export async function deleteQuietSignInFailures(db: Db, now: Date) {
    await db.run(sql`
        DELETE FROM sign_in_failures WHERE last_failed_at <= ${now.getTime() - QUIET_MS}
    `);
}
