import { app } from "#server/entry/http.ts";
import type { Env } from "#server/env.ts";
import { openMarketing } from "#server/modules/marketing/api/index.ts";
import { signSession } from "#server/modules/identity/internal/session.ts";
import type { WebHeaders } from "#server/utils/client-util.ts";
import { fakeQueue } from "./queue.ts";

const ORIGIN = "http://localhost";
export const SECRET = "test-secret";

export function testEnv(d1: D1Database): Env {
    return {
        DB: d1,
        EVENTS: fakeQueue().queue,
        SESSION_SECRET: SECRET,
        MARKETING: openMarketing(d1),
        MARKETING_WORKSPACES: ""
    };
}

// The token of someone who has signed in, without the cost of signing in.
export async function tokenOf({ id, workspaceId }: { id: number; workspaceId: number }) {
    return signSession({ memberId: id, workspaceId }, SECRET, new Date());
}

export async function cookieOf(member: { id: number; workspaceId: number }) {
    return `session=${await tokenOf(member)}`;
}

const WEB: WebHeaders = { "x-client": "web" };

type Options = { cookie?: string; body?: unknown; origin?: string; ip?: string; env?: Partial<Env> };

// A request to the real app, as our own pages would send it.
export async function send(
    d1: D1Database,
    method: "GET" | "POST",
    path: string,
    { cookie, body, origin = ORIGIN, ip, env }: Options = {}
) {
    const headers = new Headers({ origin, ...WEB });
    if (ip) headers.set("cf-connecting-ip", ip); // Cloudflare sets it in production
    if (cookie) headers.set("cookie", cookie);
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
        headers.set("content-type", "application/json");
        init.body = JSON.stringify(body);
    }
    return app.request(ORIGIN + path, init, { ...testEnv(d1), ...env });
}

// The same request from a client that isn't a browser: no cookie, no origin, only its token.
export async function sendAsApp(
    d1: D1Database,
    method: "GET" | "POST",
    path: string,
    { token, body, cookie }: { token?: string; body?: unknown; cookie?: string } = {}
) {
    const headers = new Headers();
    if (token) headers.set("authorization", `Bearer ${token}`);
    if (cookie) headers.set("cookie", cookie);
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
        headers.set("content-type", "application/json");
        init.body = JSON.stringify(body);
    }
    return app.request(ORIGIN + path, init, testEnv(d1));
}
