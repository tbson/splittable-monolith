import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";

const COOKIE = "session";
const SEVEN_DAYS = 7 * 24 * 60 * 60; // in seconds
// Page scripts can't read it, it travels over HTTPS only, and other sites' forms don't send it.
const OPTIONS = { httpOnly: true, secure: true, sameSite: "Lax", path: "/api" } as const;

// Only what never changes goes in the token. The role and the lock are read from the database
// on every request, so changing them takes effect at once.
export type Session = { memberId: number; workspaceId: number };

export async function signSession(session: Session, secret: string, now: Date) {
    requireSecret(secret);
    const expiresAt = Math.floor(now.getTime() / 1000) + SEVEN_DAYS;
    return sign({ ...session, exp: expiresAt }, secret, "HS256");
}

// The session in the request's cookie. Undefined when it is missing, forged or expired.
export async function readSession(c: Context, secret: string): Promise<Session | undefined> {
    requireSecret(secret);
    const token = getCookie(c, COOKIE);
    if (!token) return undefined;
    const claims = await verify(token, secret, "HS256").catch(() => undefined);
    const { memberId, workspaceId } = claims ?? {};
    if (typeof memberId !== "number" || typeof workspaceId !== "number") return undefined;
    return { memberId, workspaceId };
}

export function setSessionCookie(c: Context, token: string) {
    setCookie(c, COOKIE, token, { ...OPTIONS, maxAge: SEVEN_DAYS });
}

export function deleteSessionCookie(c: Context) {
    deleteCookie(c, COOKIE, OPTIONS);
}

function requireSecret(secret: string | undefined) {
    if (!secret) throw new Error("SESSION_SECRET is not set. See .dev.vars.example");
}
