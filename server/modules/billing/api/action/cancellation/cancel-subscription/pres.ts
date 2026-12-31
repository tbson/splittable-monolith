import type { Context } from "hono";
import type { Result } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

type ErrorCode = Extract<Result, { error: string }>["error"];

// A table, not a chain of ifs: a new error doesn't compile until it has a status.
const STATUS: Record<ErrorCode, 404 | 409> = {
    not_found: 404,
    already_cancelled: 409,
    unpaid_invoice: 409
};

export function present(c: Context, result: Result) {
    if ("error" in result) return ErrUtil.json(c, result, STATUS[result.error]);
    return c.json(result, 200);
}
