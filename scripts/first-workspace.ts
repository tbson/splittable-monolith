// The SQL that gives a deployed app its first workspace, with one owner. There is no sign-up.
// Usage: see "Deploy it" in README.md. The SQL goes to stdout, and the new password to stderr.
//
// An entry point, like a request: it reads the arguments, asks each module for the statements that
// write its own rows, and prints them.
import type { SQL } from "drizzle-orm";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { firstSubscriptionAction } from "#server/modules/billing/api/action/first-subscription/index.ts";
import { firstWorkspaceAction, newestWorkspaceId } from "#server/modules/identity/api/action/first-workspace/index.ts";
import { winbackTemplateAction } from "#server/modules/marketing/api/action/winback-template/index.ts";

export async function firstWorkspaceSql(emailInput: string, password: string, now: Date) {
    const email = z.email().parse(emailInput.trim().toLowerCase());
    const statements = [
        ...(await firstWorkspaceAction(email, password)),
        ...firstSubscriptionAction(newestWorkspaceId, now),
        winbackTemplateAction()
    ];
    return statements.map(asText).join(";\n");
}

// `cf d1 query` takes only text, so Drizzle writes each value into it, with its quotes escaped.
function asText(statement: SQL) {
    return new SQLiteAsyncDialect().sqlToQuery(statement.inlineParams()).sql.trim();
}

if (import.meta.main) {
    const email = process.argv[2];
    if (!email) throw new Error("Usage: node scripts/first-workspace.ts <email>");
    const password = crypto.randomUUID();
    console.log(await firstWorkspaceSql(email, password, new Date()));
    console.error(`Password for ${email}: ${password}`);
}
