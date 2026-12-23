import type { Context } from "hono";
import { deleteSessionCookie } from "#server/modules/identity/internal/session.ts";

// Nothing to decide, so there is no core.
export function signOutHandler(c: Context) {
    deleteSessionCookie(c);
    return c.json({ ok: true }, 200);
}
