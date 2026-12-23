import { sql } from "drizzle-orm";
import {
    check,
    index,
    integer,
    sqliteTable,
    text,
    unique,
    uniqueIndex
} from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";

// A customer's workspace. Every other row in the system belongs to one.
export const tenants = sqliteTable("tenants", {
    id: id(),
    name: text("name").notNull(),
    createdAt: createdAt()
});

// A person who can sign in.
export const users = sqliteTable(
    "users",
    {
        id: id(),
        email: text("email").notNull().unique(),
        createdAt: createdAt()
    },
    (t) => [check("users_email_check", sql`${t.email} = lower(${t.email})`)]
);

// A person's place in a workspace. The code calls it a member.
export const tenantsUsers = sqliteTable(
    "tenants_users",
    {
        id: id(),
        tenantId: integer("tenant_id")
            .notNull()
            .references(() => tenants.id, { onDelete: "cascade" }),
        userId: integer("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        role: text("role", { enum: ["OWNER", "USER"] }).notNull(),
        // The workspace that signing in opens.
        isPrimary: integer("is_primary", { mode: "boolean" }).notNull(),
        lockedAt: integer("locked_at", { mode: "timestamp_ms" }),
        createdAt: createdAt()
    },
    (t) => [
        unique("tenants_users_tenant_id_user_id_key").on(t.tenantId, t.userId),
        index("tenants_users_user_idx").on(t.userId),
        // At most one primary workspace per person.
        uniqueIndex("tenants_users_primary_key")
            .on(t.userId)
            .where(sql`${t.isPrimary} = 1`),
        check("tenants_users_role_check", sql`${t.role} in ('OWNER', 'USER')`)
    ]
);

export const passwordCredentials = sqliteTable("password_credentials", {
    id: id(),
    userId: integer("user_id")
        .notNull()
        .unique()
        .references(() => users.id, { onDelete: "cascade" }),
    passwordHash: text("password_hash").notNull(),
    // Wrong passwords in a row, and when the last one was.
    failedCount: integer("failed_count").notNull().default(0),
    lastFailedAt: integer("last_failed_at", { mode: "timestamp_ms" }),
    createdAt: createdAt()
});
