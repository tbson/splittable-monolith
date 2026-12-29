import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { users, workspaces, workspacesUsers } from "#server/modules/identity/schema/index.ts";

const memberColumns = {
    id: workspacesUsers.id,
    workspaceId: workspacesUsers.workspaceId,
    role: workspacesUsers.role,
    lockedAt: workspacesUsers.lockedAt
};

export async function findMember(db: Db, workspaceId: number, id: number) {
    return db
        .select(memberColumns)
        .from(workspacesUsers)
        .where(and(eq(workspacesUsers.id, id), eq(workspacesUsers.workspaceId, workspaceId)))
        .get();
}

export async function findPrimaryMember(db: Db, userId: number) {
    return db
        .select(memberColumns)
        .from(workspacesUsers)
        .where(and(eq(workspacesUsers.userId, userId), eq(workspacesUsers.isPrimary, true)))
        .get();
}

// Only inside the workspace: another workspace's person is as unknown as someone who never existed.
export async function findUserIdByEmail(db: Db, workspaceId: number, email: string) {
    const row = await db
        .select({ id: users.id })
        .from(users)
        .innerJoin(workspacesUsers, eq(workspacesUsers.userId, users.id))
        .where(and(eq(users.email, email), eq(workspacesUsers.workspaceId, workspaceId)))
        .get();
    return row?.id;
}

// The emails of many people at once, by user id. The ids travel as one JSON parameter, because D1
// allows only 100 parameters in a query.
export async function findEmails(db: Db, userIds: number[]): Promise<Map<number, string>> {
    const rows = await db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(sql`${users.id} in (select value from json_each(${JSON.stringify(userIds)}))`);
    return new Map(rows.map((row) => [row.id, row.email]));
}

// The people who decide for the workspace. A locked owner can't get in, so they aren't one of them.
export async function findOwnerEmails(db: Db, workspaceId: number): Promise<string[]> {
    const rows = await db
        .select({ email: users.email })
        .from(workspacesUsers)
        .innerJoin(users, eq(users.id, workspacesUsers.userId))
        .where(
            and(
                eq(workspacesUsers.workspaceId, workspaceId),
                eq(workspacesUsers.role, "OWNER"),
                isNull(workspacesUsers.lockedAt)
            )
        )
        .orderBy(asc(workspacesUsers.id));
    return rows.map((row) => row.email);
}

export async function findProfile(db: Db, workspaceId: number, memberId: number) {
    return db
        .select({ email: users.email, workspace: workspaces.name, role: workspacesUsers.role })
        .from(workspacesUsers)
        .innerJoin(users, eq(users.id, workspacesUsers.userId))
        .innerJoin(workspaces, eq(workspaces.id, workspacesUsers.workspaceId))
        .where(and(eq(workspacesUsers.id, memberId), eq(workspacesUsers.workspaceId, workspaceId)))
        .get();
}
