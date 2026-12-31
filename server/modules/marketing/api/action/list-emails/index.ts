import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findEmails } from "#server/modules/marketing/internal/email-repo.ts";
import { present } from "./pres.ts";

export type Result = { emails: Awaited<ReturnType<typeof findEmails>> };

export async function listEmailsAction(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // owner()
    return present(c, { emails: await findEmails(openDb(c.env.DB), workspaceId) });
}
