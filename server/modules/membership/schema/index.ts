import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";
import { subscriptions } from "#server/modules/billing/schema/index.ts";
import { users, workspaces } from "#server/modules/identity/schema/index.ts";

// A group of people inside a workspace, paid for by its own subscription.
export const teams = sqliteTable(
    "teams",
    {
        id: id(),
        // Other modules' rows: they can't be deleted while a team needs them.
        workspaceId: integer("workspace_id")
            .notNull()
            .references(() => workspaces.id, { onDelete: "restrict" }),
        subscriptionId: integer("subscription_id")
            .notNull()
            .unique()
            .references(() => subscriptions.id, { onDelete: "restrict" }),
        name: text("name").notNull(),
        // How many rows `members` has for this team. Raised in the same batch as the new row.
        memberCount: integer("member_count").notNull().default(0),
        // A copy of the plan's seat limit. Billing owns the number. Keeping it here lets one
        // statement check it, without reading another module's table.
        memberLimit: integer("member_limit").notNull(),
        createdAt: createdAt()
    },
    (t) => [
        index("teams_workspace_idx").on(t.workspaceId),
        check("teams_member_count_check", sql`${t.memberCount} >= 0`)
    ]
);

export const members = sqliteTable(
    "members",
    {
        id: id(),
        teamId: integer("team_id")
            .notNull()
            .references(() => teams.id, { onDelete: "cascade" }),
        userId: integer("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "restrict" }),
        createdAt: createdAt()
    },
    (t) => [
        unique("members_team_id_user_id_key").on(t.teamId, t.userId),
        index("members_user_idx").on(t.userId)
    ]
);
