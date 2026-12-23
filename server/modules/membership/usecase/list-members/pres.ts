import type { Context } from "hono";
import { ErrUtil } from "#server/utils/err-util.ts";
import type { Result } from "./index.ts";

export function present(c: Context, result: Result) {
    if ("error" in result) return ErrUtil.json(c, result, 404);
    return c.json(result, 200);
}
