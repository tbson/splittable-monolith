import type { Context } from "hono";
import { setSessionCookie } from "#server/modules/identity/internal/session.ts";
import { ErrUtil } from "#server/utils/err-util.ts";
import type { Result } from "./index.ts";

type ErrorCode = Extract<Result, { error: string }>["error"];

const STATUS: Record<ErrorCode, 401 | 403 | 429> = {
    invalid_credentials: 401,
    too_many_attempts: 429,
    no_workspace: 403,
    locked: 403
};

export function present(c: Context, result: Result) {
    if ("error" in result) return ErrUtil.json(c, result, STATUS[result.error]);
    setSessionCookie(c, result.token);
    return c.json({ ok: true }, 200);
}
