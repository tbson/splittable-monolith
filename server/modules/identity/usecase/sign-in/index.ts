import type { Context } from "hono";
import { type Db, openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findCredentialByEmail } from "#server/modules/identity/internal/credential-repo.ts";
import { findPrimaryMember } from "#server/modules/identity/internal/member-repo.ts";
import { DUMMY_HASH, isPasswordCorrect } from "#server/modules/identity/internal/password.ts";
import { signSession } from "#server/modules/identity/internal/session.ts";
import {
    recordFailureInAdvance,
    recordRightPassword
} from "#server/modules/identity/internal/sign-in-failure-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { IpUtil } from "#server/utils/ip-util.ts";
import { decide } from "./core.ts";
import { present } from "./pres.ts";

const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export type Input = { email: string; password: string };
export type Result =
    | { token: string }
    | ErrOf<"invalid_credentials" | "too_many_attempts" | "locked">;

export async function signIn(
    db: Db,
    sessionSecret: string,
    { email, password }: Input,
    ip: string,
    now: Date
): Promise<Result> {
    // Before anything looks for an account, so every email typed is counted alike. The lockout is
    // a rule, but it isn't in the core: only one SQL statement that checks and counts can stop
    // guesses sent in parallel. It also comes before the hash, which is expensive.
    const failure = await recordFailureInAdvance(
        db,
        email,
        ip,
        now,
        MAX_FAILURES,
        LOCKOUT_MS
    );
    if (failure.kind === "lockedOut") {
        const minutes = Math.ceil((failure.unlocksAt.getTime() - now.getTime()) / 60_000);
        return { error: "too_many_attempts", params: { minutes } };
    }

    const credential = await findCredentialByEmail(db, email);
    // Always one hash, so an unknown email takes as long as a wrong password.
    const hashOk = await isPasswordCorrect(password, credential?.passwordHash ?? DUMMY_HASH);
    // Only the right password earns another query.
    let member;
    if (credential && hashOk) member = await findPrimaryMember(db, credential.userId);

    const decision = decide({ credentialId: credential?.id, hashOk, member });

    switch (decision.kind) {
        case "invalidCredentials":
            return { error: decision.error }; // recordFailureInAdvance has counted it
        case "locked":
            await recordRightPassword(db, email, ip);
            return { error: decision.error };
        case "accepted": {
            await recordRightPassword(db, email, ip);
            const { id, workspaceId } = decision.member;
            return { token: await signSession({ memberId: id, workspaceId }, sessionSecret, now) };
        }
    }
}

export async function signInHandler(c: Context<AppEnv, string, { out: { json: Input } }>) {
    const input = c.req.valid("json");
    const result = await signIn(
        openDb(c.env.DB),
        c.env.SESSION_SECRET,
        input,
        IpUtil.addressOf(c),
        new Date()
    );
    return present(c, result);
}
