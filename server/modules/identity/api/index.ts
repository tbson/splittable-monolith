import { createMiddleware } from "hono/factory";
import type { AppEnv } from "#server/env.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

// Lets the workspace's owner through, and refuses everyone else.
export function ownerOnly() {
    return createMiddleware<AppEnv>(async (c, next) => {
        const member = c.get("member");
        if (!member) return ErrUtil.json(c, ErrUtil.NOT_SIGNED_IN, 401);
        if (member.role !== "OWNER") return ErrUtil.json(c, ErrUtil.OWNER_ONLY, 403);
        await next();
    });
}
