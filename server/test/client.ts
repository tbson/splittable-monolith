import { app } from "#server/entry/http.ts";
import type { Env } from "#server/env.ts";
import { openMarketing } from "#server/modules/marketing/api/index.ts";
import { signSession } from "#server/modules/identity/internal/session.ts";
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

// The cookie of someone who has signed in, without the cost of signing in.
export async function cookieOf({ id, workspaceId }: { id: number; workspaceId: number }) {
    return `session=${await signSession({ memberId: id, workspaceId }, SECRET, new Date())}`;
}

type Options = { cookie?: string; body?: unknown; origin?: string; env?: Partial<Env> };

// A request to the real app, as our own pages would send it.
export async function send(
    d1: D1Database,
    method: "GET" | "POST",
    path: string,
    { cookie, body, origin = ORIGIN, env }: Options = {}
) {
    const headers = new Headers({ origin });
    if (cookie) headers.set("cookie", cookie);
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
        headers.set("content-type", "application/json");
        init.body = JSON.stringify(body);
    }
    return app.request(ORIGIN + path, init, { ...testEnv(d1), ...env });
}
