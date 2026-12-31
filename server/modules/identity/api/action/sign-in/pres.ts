import type { Context } from "hono";
import { setSessionCookie } from "#server/modules/identity/internal/session.ts";
import type { Result } from "#server/modules/identity/usecase/sign-in/index.ts";
import { ClientUtil } from "#server/utils/client-util.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

type ErrorCode = Extract<Result, { error: string }>["error"];

const STATUS: Record<ErrorCode, 401 | 403 | 429> = {
    invalid_credentials: 401,
    too_many_attempts: 429,
    locked: 403
};

export function present(c: Context, result: Result) {
    if ("error" in result) return ErrUtil.json(c, result, STATUS[result.error]);
    if (ClientUtil.isWebClient(c)) return presentCookie(c, result.token);
    return presentToken(c, result.token);
}

// A browser keeps the token in a cookie that page scripts can't read. It isn't in the body.
function presentCookie(c: Context, token: string) {
    setSessionCookie(c, token);
    return c.json({ ok: true }, 200);
}

// Any other client keeps the token itself, and sends it as "Authorization: Bearer <token>".
function presentToken(c: Context, token: string) {
    return c.json({ token }, 200);
}
