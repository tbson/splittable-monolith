import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findProfile } from "#server/modules/identity/internal/member-repo.ts";

export async function whoAmIHandler(c: Context<AppEnv>) {
    const { id, workspaceId } = c.get("member")!; // signedIn()
    return c.json(await findProfile(openDb(c.env.DB), workspaceId, id), 200);
}
