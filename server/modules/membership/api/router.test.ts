import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { subscriptions } from "#server/modules/billing/schema/index.ts";
import { insertMember } from "#server/modules/membership/internal/team-repo.ts";
import { members, teams } from "#server/modules/membership/schema/index.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";

const d1 = await startTestD1();
const db = openDb(d1);

type Person = { id: number; workspaceId: number };

let workspaces = 0;
async function newWorkspace() {
    workspaces += 1;
    const n = workspaces;
    const workspace = await seedWorkspace(db, `Workspace ${n}`, `owner${n}@example.test`);
    let people = 0;
    // Someone in the workspace who isn't in any team yet.
    async function newPerson() {
        people += 1;
        const email = `person${people}@workspace${n}.test`;
        return { ...(await seedMember(db, workspace.workspaceId, email, "USER")), email };
    }
    return { ...workspace, newPerson };
}

async function createTeamAs(person: Person, subscriptionId: number, name = "Design") {
    const body = { name, subscriptionId };
    return send(d1, "POST", "/api/teams", { cookie: await cookieOf(person), body });
}

async function addMemberAs(person: Person, teamId: number, email: string) {
    const cookie = await cookieOf(person);
    return send(d1, "POST", `/api/teams/${teamId}/members`, { cookie, body: { email } });
}

async function listMembersAs(person: Person, teamId: number) {
    return send(d1, "GET", `/api/teams/${teamId}/members`, { cookie: await cookieOf(person) });
}

// A team with a limit of 5 and some members.
async function newTeam(memberCount = 0) {
    const workspace = await newWorkspace();
    const res = await createTeamAs(workspace.owner, workspace.subscriptionId);
    expect(res.status).toBe(201);
    const { id: teamId } = (await res.json()) as { id: number };
    for (let i = 0; i < memberCount; i++) {
        const { email } = await workspace.newPerson();
        expect((await addMemberAs(workspace.owner, teamId, email)).status).toBe(201);
    }
    return { ...workspace, teamId };
}

// The invariant, read from the rows: the counter tells the truth.
async function countMembers(teamId: number) {
    const rows = await db.select().from(members).where(eq(members.teamId, teamId));
    const team = await db.select().from(teams).where(eq(teams.id, teamId)).get();
    expect(team?.memberCount).toBe(rows.length);
    return rows.length;
}

async function cancelSubscription(id: number) {
    await db
        .update(subscriptions)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(subscriptions.id, id));
}

test("a new team copies its limit from the plan, and starts empty", async () => {
    const { teamId } = await newTeam();
    const team = await db.select().from(teams).where(eq(teams.id, teamId)).get();
    expect(team).toMatchObject({ name: "Design", memberLimit: 5, memberCount: 0 });
});

test("a subscription pays for one team, also when two are created at once", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    const responses = await Promise.all([
        createTeamAs(owner, subscriptionId, "One"),
        createTeamAs(owner, subscriptionId, "Two")
    ]);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    const again = await createTeamAs(owner, subscriptionId, "Three");
    expect(await again.json()).toMatchObject({ error: "subscription_in_use" });
});

test("another workspace's subscription can't pay for your team", async () => {
    const theirs = await newWorkspace();
    const mine = await newWorkspace();
    expect((await createTeamAs(mine.owner, theirs.subscriptionId)).status).toBe(404);
});

test("a cancelled subscription can't start a team", async () => {
    const { owner, subscriptionId } = await newWorkspace();
    await cancelSubscription(subscriptionId);
    const res = await createTeamAs(owner, subscriptionId);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "subscription_lapsed" });
});

test("the members of a team are listed with their emails, oldest first", async () => {
    const { owner, teamId, newPerson } = await newTeam();
    const [first, second] = [await newPerson(), await newPerson()];
    await addMemberAs(owner, teamId, first.email);
    await addMemberAs(owner, teamId, ` ${second.email.toUpperCase()} `);
    const res = await listMembersAs(first, teamId); // anyone in the workspace may look
    expect(res.status).toBe(200);
    const list = (await res.json()) as { members: { email: string }[] };
    expect(list.members.map((member) => member.email)).toEqual([first.email, second.email]);
});

test("a full team refuses, and says its limit", async () => {
    const { owner, teamId, newPerson } = await newTeam(5);
    const res = await addMemberAs(owner, teamId, (await newPerson()).email);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
        error: "team_full",
        params: { limit: 5 },
        message: "This team already has 5 members."
    });
    expect(await countMembers(teamId)).toBe(5);
});

test("ten people at once for two seats: exactly two get in", async () => {
    const { owner, teamId, newPerson } = await newTeam(3);
    const people = await Promise.all(Array.from({ length: 10 }, newPerson));
    const responses = await Promise.all(
        people.map((person) => addMemberAs(owner, teamId, person.email))
    );
    expect(responses.filter((res) => res.status === 201)).toHaveLength(2);
    expect(responses.filter((res) => res.status === 409)).toHaveLength(8);
    expect(await countMembers(teamId)).toBe(5);
});

test("the same person ten times at once takes one seat", async () => {
    const { owner, teamId, newPerson } = await newTeam();
    const { email } = await newPerson();
    const responses = await Promise.all(
        Array.from({ length: 10 }, () => addMemberAs(owner, teamId, email))
    );
    expect(responses.filter((res) => res.status === 201)).toHaveLength(1);
    expect(responses.filter((res) => res.status === 409)).toHaveLength(9);
    expect(await countMembers(teamId)).toBe(1);
    const again = await addMemberAs(owner, teamId, email);
    expect(await again.json()).toMatchObject({ error: "already_member" });
});

test("the write refuses by itself when the facts changed after they were loaded", async () => {
    const { teamId, newPerson } = await newTeam(3);
    const [first, last, late] = [await newPerson(), await newPerson(), await newPerson()];
    const now = new Date();
    expect(await insertMember(db, teamId, first.userId, now)).toEqual({ kind: "added" });
    // A seat is still free, so only the check on the person can refuse.
    expect(await insertMember(db, teamId, first.userId, now)).toEqual({ kind: "alreadyMember" });
    expect(await insertMember(db, teamId, last.userId, now)).toEqual({ kind: "added" });
    expect(await insertMember(db, teamId, late.userId, now)).toEqual({ kind: "teamFull", limit: 5 });
    expect(await countMembers(teamId)).toBe(5);
});

test("a team whose subscription has ended doesn't grow", async () => {
    const cancelled = await newTeam();
    await cancelSubscription(cancelled.subscriptionId);
    const { email } = await cancelled.newPerson();
    const res = await addMemberAs(cancelled.owner, cancelled.teamId, email);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "subscription_lapsed" });

    // Not cancelled, but the paid period is over.
    const expired = await newTeam();
    await db
        .update(subscriptions)
        .set({ endsAt: new Date(Date.now() - 1000) })
        .where(eq(subscriptions.id, expired.subscriptionId));
    const person = await expired.newPerson();
    expect((await addMemberAs(expired.owner, expired.teamId, person.email)).status).toBe(403);
});

test("another workspace's team doesn't exist for you", async () => {
    const theirs = await newTeam(1);
    const mine = await newTeam(1);
    const { email } = await mine.newPerson();
    expect((await addMemberAs(mine.owner, theirs.teamId, email)).status).toBe(404);
    expect((await listMembersAs(mine.owner, theirs.teamId)).status).toBe(404);
    expect(await countMembers(theirs.teamId)).toBe(1);
});

test("another workspace's person is unknown to you", async () => {
    const theirs = await newWorkspace();
    const mine = await newTeam();
    const { email } = await theirs.newPerson();
    const stranger = await addMemberAs(mine.owner, mine.teamId, email);
    const nobody = await addMemberAs(mine.owner, mine.teamId, "nobody@example.test");
    expect(stranger.status).toBe(404);
    expect(await stranger.json()).toMatchObject({ error: "not_in_workspace" });
    expect(nobody.status).toBe(404);
});

test("only an owner may add people", async () => {
    const { teamId, newPerson } = await newTeam();
    const [user, other] = [await newPerson(), await newPerson()];
    expect((await addMemberAs(user, teamId, other.email)).status).toBe(403);
    expect(await countMembers(teamId)).toBe(0);
});

test("everyone in the workspace sees its teams, and nobody else's", async () => {
    await newTeam(1);
    const { teamId, newPerson } = await newTeam(2);
    const cookie = await cookieOf(await newPerson());
    const res = await send(d1, "GET", "/api/teams", { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
        teams: [{ id: teamId, name: "Design", memberCount: 2, memberLimit: 5 }]
    });
    expect((await send(d1, "GET", "/api/teams")).status).toBe(401);
});
