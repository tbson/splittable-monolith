import { type SQL, sql } from "drizzle-orm";
import { hashPassword } from "./password.ts";

// The workspace that was created last, for another module's statement in the same batch.
export const newestWorkspaceId = sql`(SELECT max(id) FROM workspaces)`;

// A workspace and the person who owns it, for scripts/first-workspace.ts. These are statements to
// send, not queries that run here: the command has no connection to the database.
export async function firstWorkspaceStatements(email: string, password: string): Promise<SQL[]> {
    const passwordHash = await hashPassword(password);
    return [
        sql`INSERT INTO workspaces (name) VALUES ('My workspace')`,
        sql`INSERT INTO users (email) VALUES (${email})`,
        sql`
            INSERT INTO password_credentials (user_id, password_hash)
            SELECT id, ${passwordHash} FROM users WHERE email = ${email}
        `,
        sql`
            INSERT INTO workspaces_users (workspace_id, user_id, role, is_primary)
            SELECT ${newestWorkspaceId}, id, 'OWNER', 1 FROM users WHERE email = ${email}
        `
    ];
}
