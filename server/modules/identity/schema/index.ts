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
export const workspaces = sqliteTable("workspaces", {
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
export const workspacesUsers = sqliteTable(
    "workspaces_users",
    {
        id: id(),
        workspaceId: integer("workspace_id")
            .notNull()
            .references(() => workspaces.id, { onDelete: "cascade" }),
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
        unique("workspaces_users_workspace_id_user_id_key").on(t.workspaceId, t.userId),
        index("workspaces_users_user_idx").on(t.userId),
        // At most one primary workspace per person.
        uniqueIndex("workspaces_users_primary_key")
            .on(t.userId)
            .where(sql`${t.isPrimary} = 1`),
        check("workspaces_users_role_check", sql`${t.role} in ('OWNER', 'USER')`)
    ]
);

export const passwordCredentials = sqliteTable("password_credentials", {
    id: id(),
    userId: integer("user_id")
        .notNull()
        .unique()
        .references(() => users.id, { onDelete: "cascade" }),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt()
});

// Wrong passwords in a row, by the email typed and the address it was typed from, so a stranger
// elsewhere can't lock a person out. No foreign key to users on purpose: an unknown email is
// counted too, so the lockout never says whether an account exists.
export const signInFailures = sqliteTable(
    "sign_in_failures",
    {
        id: id(),
        email: text("email").notNull(),
        ip: text("ip").notNull().default(""), // the default is for rows older than the column
        failedCount: integer("failed_count").notNull(),
        lastFailedAt: integer("last_failed_at", { mode: "timestamp_ms" }).notNull(),
        createdAt: createdAt()
    },
    (t) => [
        unique("sign_in_failures_email_ip_key").on(t.email, t.ip),
        index("sign_in_failures_last_failed_idx").on(t.lastFailedAt) // for the cleanup
    ]
);
