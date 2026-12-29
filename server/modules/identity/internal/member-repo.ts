import { type SQL, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import type { RoleName } from "#server/env.ts";

export async function findMember(db: Db, workspaceId: number, id: number) {
    return findOneMember(db, sql`id = ${id} AND workspace_id = ${workspaceId}`);
}

export async function findPrimaryMember(db: Db, userId: number) {
    return findOneMember(db, sql`user_id = ${userId} AND is_primary = 1`);
}

async function findOneMember(db: Db, condition: SQL) {
    const row = await db.get<
        { id: number; workspaceId: number; role: RoleName; lockedAt: number | null } | undefined
    >(sql`
        SELECT id, workspace_id AS workspaceId, role, locked_at AS lockedAt
        FROM workspaces_users
        WHERE ${condition}
    `);
    if (!row) return undefined;
    return { ...row, lockedAt: row.lockedAt === null ? null : new Date(row.lockedAt) };
}

// Only inside the workspace: another workspace's person is as unknown as someone who never existed.
export async function findUserIdByEmail(db: Db, workspaceId: number, email: string) {
    const row = await db.get<{ id: number } | undefined>(sql`
        SELECT u.id
        FROM users u
        JOIN workspaces_users w ON w.user_id = u.id
        WHERE u.email = ${email} AND w.workspace_id = ${workspaceId}
    `);
    return row?.id;
}

// The emails of many people at once, by user id. The ids travel as one JSON parameter, because D1
// allows only 100 parameters in a query.
export async function findEmails(db: Db, userIds: number[]): Promise<Map<number, string>> {
    const rows = await db.all<{ id: number; email: string }>(sql`
        SELECT id, email FROM users
        WHERE id IN (SELECT value FROM json_each(${JSON.stringify(userIds)}))
    `);
    return new Map(rows.map((row) => [row.id, row.email]));
}

// The people who decide for the workspace. A locked owner can't get in, so they aren't one of them.
export async function findOwnerEmails(db: Db, workspaceId: number): Promise<string[]> {
    const rows = await db.all<{ email: string }>(sql`
        SELECT u.email
        FROM workspaces_users w
        JOIN users u ON u.id = w.user_id
        WHERE w.workspace_id = ${workspaceId} AND w.role = 'OWNER' AND w.locked_at IS NULL
        ORDER BY w.id
    `);
    return rows.map((row) => row.email);
}

export async function findProfile(db: Db, workspaceId: number, memberId: number) {
    return db.get<{ email: string; workspace: string; role: RoleName } | undefined>(sql`
        SELECT u.email, s.name AS workspace, w.role
        FROM workspaces_users w
        JOIN users u ON u.id = w.user_id
        JOIN workspaces s ON s.id = w.workspace_id
        WHERE w.id = ${memberId} AND w.workspace_id = ${workspaceId}
    `);
}
