import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { passwordCredentials, workspacesUsers } from "#server/modules/identity/schema/index.ts";
import { send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { PASSWORD, seedPerson, seedWorkspace } from "#server/test/seed.ts";

const d1 = await startTestD1();
const db = openDb(d1);

function signIn(email: string, password: string) {
    return send(d1, "POST", "/api/identity/sign-in", { body: { email, password } });
}

async function guessWrong(email: string, times: number) {
    for (let i = 0; i < times; i++) expect((await signIn(email, "wrong")).status).toBe(401);
}

// Moves the last failure into the past, as if the time had gone by.
async function letMinutesPass(userId: number, minutes: number) {
    await db
        .update(passwordCredentials)
        .set({ lastFailedAt: new Date(Date.now() - minutes * 60_000) })
        .where(eq(passwordCredentials.userId, userId));
}

test("signing in opens your workspace, and scripts can't read the cookie", async () => {
    await seedWorkspace(db, "Acme", "ann@example.test");
    const res = await signIn(" Ann@Example.test ", PASSWORD);
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");

    const me = await send(d1, "GET", "/api/identity/me", { cookie: cookie.split(";")[0] });
    expect(await me.json()).toEqual({
        email: "ann@example.test",
        workspace: "Acme",
        role: "OWNER"
    });
});

test("an unknown email and a wrong password get the same answer", async () => {
    await seedWorkspace(db, "Same", "same@example.test");
    const wrong = await signIn("same@example.test", "wrong");
    const unknown = await signIn("nobody@example.test", "wrong");
    expect(unknown.status).toBe(wrong.status);
    expect(await unknown.json()).toEqual(await wrong.json());
});

test("five wrong passwords, then even the right one waits", async () => {
    const { owner } = await seedWorkspace(db, "Five", "five@example.test");
    await guessWrong("five@example.test", 5);
    const refused = await signIn("five@example.test", PASSWORD);
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({
        error: "too_many_attempts",
        params: { minutes: 15 }
    });

    await letMinutesPass(owner.userId, 14);
    const almost = await signIn("five@example.test", PASSWORD);
    expect(await almost.json()).toMatchObject({
        params: { minutes: 1 },
        message: "Too many wrong passwords. Try again in 1 minute."
    });

    await letMinutesPass(owner.userId, 15);
    expect((await signIn("five@example.test", PASSWORD)).status).toBe(200);
});

test("the right password ends the run of failures", async () => {
    await seedWorkspace(db, "Four", "four@example.test");
    await guessWrong("four@example.test", 4);
    expect((await signIn("four@example.test", PASSWORD)).status).toBe(200);
    await guessWrong("four@example.test", 4);
    expect((await signIn("four@example.test", PASSWORD)).status).toBe(200);
});

test("twenty guesses at once: only five are checked", async () => {
    await seedWorkspace(db, "Parallel", "parallel@example.test");
    const responses = await Promise.all(
        Array.from({ length: 20 }, () => signIn("parallel@example.test", "wrong"))
    );
    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([...Array(5).fill(401), ...Array(15).fill(429)]);
});

test("locked is told only to someone with the right password", async () => {
    const { owner } = await seedWorkspace(db, "Locked", "locked@example.test");
    await db
        .update(workspacesUsers)
        .set({ lockedAt: new Date() })
        .where(eq(workspacesUsers.id, owner.id));
    const wrong = await signIn("locked@example.test", "wrong");
    expect(await wrong.json()).toMatchObject({ error: "invalid_credentials" });
    const right = await signIn("locked@example.test", PASSWORD);
    expect(right.status).toBe(403);
    expect(await right.json()).toMatchObject({ error: "locked" });
    expect(right.headers.get("set-cookie")).toBeNull();
});

test("a person with no workspace is refused", async () => {
    await seedPerson(db, "alone@example.test");
    const res = await signIn("alone@example.test", PASSWORD);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "no_workspace" });
});

test("signing out clears the cookie", async () => {
    const res = await send(d1, "POST", "/api/identity/sign-out");
    expect(res.headers.get("set-cookie")).toMatch(/^session=;.*Max-Age=0/);
});

test("a body that isn't an email and a password is refused", async () => {
    expect((await signIn("not an email", PASSWORD)).status).toBe(400);
});
