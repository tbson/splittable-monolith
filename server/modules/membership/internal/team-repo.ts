import { and, asc, eq, lt, notExists, sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import { members, teams } from "#server/modules/membership/schema/index.ts";

export async function findTeam(db: Db, workspaceId: number, id: number) {
    return db
        .select({ id: teams.id, subscriptionId: teams.subscriptionId })
        .from(teams)
        .where(and(eq(teams.id, id), eq(teams.workspaceId, workspaceId)))
        .get();
}

export async function findTeams(db: Db, workspaceId: number) {
    return db
        .select({
            id: teams.id,
            name: teams.name,
            memberCount: teams.memberCount,
            memberLimit: teams.memberLimit
        })
        .from(teams)
        .where(eq(teams.workspaceId, workspaceId))
        .orderBy(asc(teams.id));
}

type NewTeam = { workspaceId: number; subscriptionId: number; name: string; memberLimit: number };

// The unique index decides whether the subscription is free, so two requests can't both take it.
export async function insertTeam(
    db: Db,
    team: NewTeam
): Promise<{ kind: "created"; id: number } | { kind: "subscriptionInUse" }> {
    const created = await db
        .insert(teams)
        .values(team)
        .onConflictDoNothing({ target: teams.subscriptionId })
        .returning({ id: teams.id });
    if (!created[0]) return { kind: "subscriptionInUse" };
    return { kind: "created", id: created[0].id };
}

export async function isMember(db: Db, teamId: number, userId: number) {
    const row = await db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.teamId, teamId), eq(members.userId, userId)))
        .get();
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
    const sameMember = db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.teamId, teamId), eq(members.userId, userId)));

    const [, added] = await db.batch([
        // The rule: nobody is added to a full team. One statement checks the counter and raises
        // it, so of two requests for the last seat, one finds the team full.
        db
            .update(teams)
            .set({ memberCount: sql`${teams.memberCount} + 1` })
            .where(
                and(
                    eq(teams.id, teamId),
                    lt(teams.memberCount, teams.memberLimit),
                    notExists(sameMember)
                )
            ),
        // Fills the seat just taken: the only time the counter is ahead of the rows.
        db
            .insert(members)
            .select(
                db
                    .select({
                        id: sql<number>`null`.as("id"),
                        teamId: teams.id,
                        userId: sql<number>`${userId}`.as("user_id"),
                        createdAt: sql<Date>`${now.getTime()}`.as("created_at")
                    })
                    .from(teams)
                    .where(
                        and(
                            eq(teams.id, teamId),
                            sql`${teams.memberCount} > (select count(*) from ${members} where ${members.teamId} = ${teamId})`
                        )
                    )
            )
            .returning({ id: members.id })
    ]);
    if (added.length > 0) return { kind: "added" };

    // Refused. Find out why, for the message only: the refusal itself already happened.
    if (await isMember(db, teamId, userId)) return { kind: "alreadyMember" };
    const team = await db
        .select({ limit: teams.memberLimit })
        .from(teams)
        .where(eq(teams.id, teamId))
        .get();
    return { kind: "teamFull", limit: team?.limit ?? 0 };
}

export async function findMembers(db: Db, teamId: number) {
    return db
        .select({ userId: members.userId, joinedAt: members.createdAt })
        .from(members)
        .where(eq(members.teamId, teamId))
        .orderBy(asc(members.id));
}
