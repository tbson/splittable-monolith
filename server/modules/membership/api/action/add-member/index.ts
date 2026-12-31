import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { addMember, type Body, type Params } from "#server/modules/membership/usecase/add-member/index.ts";
import { present } from "./pres.ts";

export async function addMemberAction(
    c: Context<AppEnv, string, { out: { param: Params; json: Body } }>
) {
    const { workspaceId } = c.get("member")!; // owner()
    const input = { ...c.req.valid("param"), ...c.req.valid("json") };
    return present(c, await addMember(openDb(c.env.DB), workspaceId, input, new Date()));
}
