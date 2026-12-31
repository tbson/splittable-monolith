import type { Context } from "hono";
import type { Result } from "#server/modules/membership/usecase/create-team/index.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

type ErrorCode = Extract<Result, { error: string }>["error"];

const STATUS: Record<ErrorCode, 403 | 404 | 409> = {
    not_found: 404,
    subscription_lapsed: 403,
    subscription_in_use: 409
};

export function present(c: Context, result: Result) {
    if ("error" in result) return ErrUtil.json(c, result, STATUS[result.error]);
    return c.json(result, 201);
}
