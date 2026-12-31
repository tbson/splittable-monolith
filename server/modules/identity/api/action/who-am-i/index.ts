import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findProfile } from "#server/modules/identity/internal/member-repo.ts";
import { present } from "./pres.ts";

export type Result = Awaited<ReturnType<typeof findProfile>>;

export async function whoAmIAction(c: Context<AppEnv>) {
    const { id, workspaceId } = c.get("member")!; // signedIn()
    return present(c, await findProfile(openDb(c.env.DB), workspaceId, id));
}
