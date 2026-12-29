import type { Context } from "hono";
import { type Db, openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findEmails } from "#server/modules/identity/api/index.ts";
import { findMembers, findTeam } from "#server/modules/membership/internal/team-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { present } from "./pres.ts";

export type Input = { id: number };
export type Result =
    | { members: { userId: number; email: string | undefined; joinedAt: Date }[] }
    | ErrOf<"not_found">;

export async function listMembers(db: Db, workspaceId: number, { id }: Input): Promise<Result> {
    const team = await findTeam(db, workspaceId, id);
    if (!team) return { error: "not_found" };

    // The emails belong to Identity. No join across modules: one call for the whole list.
    const members = await findMembers(db, team.id);
    const emails = await findEmails(
        db,
        members.map((member) => member.userId)
    );
    return {
        members: members.map((member) => ({ ...member, email: emails.get(member.userId) }))
    };
}

export async function listMembersHandler(c: Context<AppEnv, string, { out: { param: Input } }>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    const input = c.req.valid("param");
    return present(c, await listMembers(openDb(c.env.DB), workspaceId, input));
}
