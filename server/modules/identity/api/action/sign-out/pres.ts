import type { Context } from "hono";
import { deleteSessionCookie } from "#server/modules/identity/internal/session.ts";

export function present(c: Context) {
    deleteSessionCookie(c);
    return c.json({ ok: true }, 200);
}
