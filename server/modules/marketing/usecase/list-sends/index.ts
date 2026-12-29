import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findSends } from "#server/modules/marketing/internal/send-repo.ts";

export async function listSendsHandler(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // owner()
    return c.json({ sends: await findSends(openDb(c.env.DB), workspaceId) }, 200);
}
