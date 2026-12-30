import type { Context, MiddlewareHandler } from "hono";
import { csrf } from "hono/csrf";
import { matchedRoutes } from "hono/route";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findMember } from "#server/modules/identity/internal/member-repo.ts";
import { readSession } from "#server/modules/identity/internal/session.ts";
import { ErrUtil } from "#server/utils/err-util.ts";
import { accessByEndpoint } from "./access.ts";

const checkOrigin = csrf();

// Reads the route's marker, and lets the request through or refuses it. Other middleware mounted
// under the same path counts as an unmarked route: a mistake closes a door, it never opens one.
export const guard: MiddlewareHandler<AppEnv> = async (c, next) => {
    const routes = matchedRoutes(c).filter((route) => route.handler !== guard);
    if (routes.length === 0) return next(); // no such page: 404

    // Several routes can match one URL (/:id and /sign-in). All of them must agree to open.
    const access = new Set(accessByEndpoint(routes).values());
    if (access.has("unmarked")) return ErrUtil.json(c, { error: ErrUtil.FORBIDDEN }, 403);
    if (access.size === 1 && access.has("anyone")) return next();

    const found = await readSession(c, c.env.SESSION_SECRET);
    if (!found) return ErrUtil.json(c, { error: ErrUtil.NOT_SIGNED_IN }, 401);
    const { session, sentBy } = found;
    // The browser sends the cookie by itself, so the request must prove it comes from our pages.
    if (sentBy === "cookie" && !(await isFromOwnPages(c))) {
        return ErrUtil.json(c, { error: ErrUtil.OTHER_SITE }, 403);
    }

    const member = await findMember(openDb(c.env.DB), session.workspaceId, session.memberId);
    if (!member) return ErrUtil.json(c, { error: ErrUtil.NOT_SIGNED_IN }, 401); // removed since
    if (member.lockedAt) return ErrUtil.json(c, { error: ErrUtil.LOCKED }, 403);
    if (access.has("owner") && member.role !== "OWNER") {
        return ErrUtil.json(c, { error: ErrUtil.FORBIDDEN }, 403);
    }
    c.set("member", { id: member.id, workspaceId: member.workspaceId, role: member.role });
    await next();
};

async function isFromOwnPages(c: Context) {
    try {
        await checkOrigin(c, async () => {});
        return true;
    } catch {
        return false; // Hono's check throws when it refuses
    }
}
