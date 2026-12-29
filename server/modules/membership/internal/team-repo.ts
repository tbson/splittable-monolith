import { sql } from "drizzle-orm";
import { batch, type Db } from "#server/db/client.ts";

export async function findTeam(db: Db, workspaceId: number, id: number) {
    return db.get<{ id: number; subscriptionId: number } | undefined>(sql`
        SELECT id, subscription_id AS subscriptionId
        FROM teams
        WHERE id = ${id} AND workspace_id = ${workspaceId}
    `);
}

export async function findTeams(db: Db, workspaceId: number) {
    return db.all<{ id: number; name: string; memberCount: number; memberLimit: number }>(sql`
        SELECT id, name, member_count AS memberCount, member_limit AS memberLimit
        FROM teams
        WHERE workspace_id = ${workspaceId}
        ORDER BY id
    `);
}

type NewTeam = { workspaceId: number; subscriptionId: number; name: string; memberLimit: number };

// The unique index decides whether the subscription is free, so two requests can't both take it.
export async function insertTeam(
    db: Db,
    team: NewTeam
): Promise<{ kind: "created"; id: number } | { kind: "subscriptionInUse" }> {
    const created = await db.all<{ id: number }>(sql`
        INSERT INTO teams (workspace_id, subscription_id, name, member_limit)
        VALUES (${team.workspaceId}, ${team.subscriptionId}, ${team.name}, ${team.memberLimit})
        ON CONFLICT (subscription_id) DO NOTHING
        RETURNING id
    `);
    if (!created[0]) return { kind: "subscriptionInUse" };
    return { kind: "created", id: created[0].id };
}

export async function isMember(db: Db, teamId: number, userId: number) {
    const row = await db.get(sql`
        SELECT id FROM members WHERE team_id = ${teamId} AND user_id = ${userId}
    `);
    return row !== undefined;
}

type InsertOutcome =
    | { kind: "added" }
    | { kind: "alreadyMember" }
    | { kind: "teamFull"; limit: number };

// Takes a seat and fills it: both or neither. `teamId` must come from findTeam, which checks
// the workspace.
export async function insertMember(
    db: Db,
    teamId: number,
    userId: number,
    now: Date
): Promise<InsertOutcome> {
    const [, added] = await batch(db, [
        // The rule: nobody is added to a full team. One statement checks the counter and raises
        // it, so of two requests for the last seat, one finds the team full.
        sql`
            UPDATE teams SET member_count = member_count + 1
            WHERE id = ${teamId} AND member_count < member_limit
              AND NOT EXISTS (
                  SELECT 1 FROM members WHERE team_id = ${teamId} AND user_id = ${userId}
              )
        `,
        // Fills the seat just taken: the only time the counter is ahead of the rows.
        sql`
            INSERT INTO members (team_id, user_id, created_at)
            SELECT id, ${userId}, ${now.getTime()}
            FROM teams
            WHERE id = ${teamId}
              AND member_count > (SELECT count(*) FROM members WHERE team_id = ${teamId})
            RETURNING id
        `
    ]);
    if (added.length > 0) return { kind: "added" };

    // Refused. Find out why, for the message only: the refusal itself already happened.
    if (await isMember(db, teamId, userId)) return { kind: "alreadyMember" };
    const team = await db.get<{ limit: number } | undefined>(sql`
        SELECT member_limit AS "limit" FROM teams WHERE id = ${teamId}
    `);
    return { kind: "teamFull", limit: team?.limit ?? 0 };
}

export async function findMembers(db: Db, teamId: number) {
    const rows = await db.all<{ userId: number; joinedAt: number }>(sql`
        SELECT user_id AS userId, created_at AS joinedAt
        FROM members
        WHERE team_id = ${teamId}
        ORDER BY id
    `);
    return rows.map((row) => ({ ...row, joinedAt: new Date(row.joinedAt) }));
}
