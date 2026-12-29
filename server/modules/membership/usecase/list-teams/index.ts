import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findTeams } from "#server/modules/membership/internal/team-repo.ts";

export async function listTeamsHandler(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    return c.json({ teams: await findTeams(openDb(c.env.DB), workspaceId) }, 200);
}
