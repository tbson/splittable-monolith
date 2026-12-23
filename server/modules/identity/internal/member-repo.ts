import { and, eq } from "drizzle-orm";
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

export async function findProfile(db: Db, tenantId: number, memberId: number) {
    return db
        .select({ email: users.email, workspace: tenants.name, role: tenantsUsers.role })
        .from(tenantsUsers)
        .innerJoin(users, eq(users.id, tenantsUsers.userId))
        .innerJoin(tenants, eq(tenants.id, tenantsUsers.tenantId))
        .where(and(eq(tenantsUsers.id, memberId), eq(tenantsUsers.tenantId, tenantId)))
        .get();
}
