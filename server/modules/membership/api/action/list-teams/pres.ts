import type { Context } from "hono";
import type { Result } from "./index.ts";

export function present(c: Context, result: Result) {
    return c.json(result, 200);
}
