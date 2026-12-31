import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { createTeam, type Input } from "#server/modules/membership/usecase/create-team/index.ts";
import { present } from "./pres.ts";

export async function createTeamAction(c: Context<AppEnv, string, { out: { json: Input } }>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    const input = c.req.valid("json");
    return present(c, await createTeam(openDb(c.env.DB), workspaceId, input, new Date()));
}
