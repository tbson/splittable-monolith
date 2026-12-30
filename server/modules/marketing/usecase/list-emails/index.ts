import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findEmails } from "#server/modules/marketing/internal/email-repo.ts";

export async function listEmailsHandler(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // owner()
    return c.json({ emails: await findEmails(openDb(c.env.DB), workspaceId) }, 200);
}
