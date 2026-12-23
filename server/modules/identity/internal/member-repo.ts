import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { tenants, tenantsUsers, users } from "#server/modules/identity/schema/index.ts";

const memberColumns = {
    id: tenantsUsers.id,
    tenantId: tenantsUsers.tenantId,
    role: tenantsUsers.role,
    lockedAt: tenantsUsers.lockedAt
};

export async function findMember(db: Db, tenantId: number, id: number) {
    return db
        .select(memberColumns)
        .from(tenantsUsers)
        .where(and(eq(tenantsUsers.id, id), eq(tenantsUsers.tenantId, tenantId)))
        .get();
}

export async function findPrimaryMember(db: Db, userId: number) {
    return db
        .select(memberColumns)
        .from(tenantsUsers)
        .where(and(eq(tenantsUsers.userId, userId), eq(tenantsUsers.isPrimary, true)))
        .get();
}

// Only inside the workspace: another workspace's person is as unknown as someone who never existed.
export async function findUserIdByEmail(db: Db, tenantId: number, email: string) {
    const row = await db
        .select({ id: users.id })
        .from(users)
        .innerJoin(tenantsUsers, eq(tenantsUsers.userId, users.id))
        .where(and(eq(users.email, email), eq(tenantsUsers.tenantId, tenantId)))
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
export async function findOwnerEmails(db: Db, tenantId: number): Promise<string[]> {
    const rows = await db
        .select({ email: users.email })
        .from(tenantsUsers)
        .innerJoin(users, eq(users.id, tenantsUsers.userId))
        .where(
            and(
                eq(tenantsUsers.tenantId, tenantId),
                eq(tenantsUsers.role, "OWNER"),
                isNull(tenantsUsers.lockedAt)
            )
        )
        .orderBy(asc(tenantsUsers.id));
    return rows.map((row) => row.email);
}

export async function findProfile(db: Db, tenantId: number, memberId: number) {
    return db
        .select({ email: users.email, workspace: tenants.name, role: tenantsUsers.role })
        .from(tenantsUsers)
        .innerJoin(users, eq(users.id, tenantsUsers.userId))
        .innerJoin(tenants, eq(tenants.id, tenantsUsers.tenantId))
        .where(and(eq(tenantsUsers.id, memberId), eq(tenantsUsers.tenantId, tenantId)))
        .get();
}
