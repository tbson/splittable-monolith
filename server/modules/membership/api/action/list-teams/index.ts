import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findTeams } from "#server/modules/membership/internal/team-repo.ts";
import { present } from "./pres.ts";

export type Result = { teams: Awaited<ReturnType<typeof findTeams>> };

export async function listTeamsAction(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    return present(c, { teams: await findTeams(openDb(c.env.DB), workspaceId) });
}
