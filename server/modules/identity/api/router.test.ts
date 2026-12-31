import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { send, sendAsApp } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { PASSWORD, seedPerson, seedWorkspace } from "#server/test/seed.ts";

const d1 = await startTestD1();
const db = openDb(d1);

const HOME = "203.0.113.7";
const ELSEWHERE = "198.51.100.9";

function signIn(email: string, password: string, ip = HOME) {
    return send(d1, "POST", "/api/identity/sign-in", { body: { email, password }, ip });
}

async function guessWrong(email: string, times: number, ip = HOME) {
    for (let i = 0; i < times; i++) expect((await signIn(email, "wrong", ip)).status).toBe(401);
}

// Moves the last failure into the past, as if the time had gone by.
async function letMinutesPass(email: string, minutes: number) {
    await db.run(sql`
        UPDATE sign_in_failures SET last_failed_at = ${Date.now() - minutes * 60_000}
        WHERE email = ${email}
    `);
}

test("signing in opens your workspace, and scripts can't read the cookie", async () => {
    await seedWorkspace(db, "Acme", "ann@example.test");
    const res = await signIn(" Ann@Example.test ", PASSWORD);
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(await res.json()).toEqual({ ok: true }); // the token is in the cookie only

    const me = await send(d1, "GET", "/api/identity/me", { cookie: cookie.split(";")[0] });
    expect(await me.json()).toEqual({
        email: "ann@example.test",
        workspace: "Acme",
        role: "OWNER"
    });
});

test("a client that isn't a browser gets the token, and signs its requests with it", async () => {
    await seedWorkspace(db, "Mobile", "mobile@example.test");
    const body = { email: "mobile@example.test", password: PASSWORD };
    const res = await sendAsApp(d1, "POST", "/api/identity/sign-in", { body });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    const { token } = (await res.json()) as { token: string };

    const me = await sendAsApp(d1, "GET", "/api/identity/me", { token });
    expect(await me.json()).toMatchObject({ email: "mobile@example.test", workspace: "Mobile" });
});

test("an unknown email and a wrong password get the same answer", async () => {
    await seedWorkspace(db, "Same", "same@example.test");
    const wrong = await signIn("same@example.test", "wrong");
    const unknown = await signIn("nobody@example.test", "wrong");
    expect(unknown.status).toBe(wrong.status);
    expect(await unknown.json()).toEqual(await wrong.json());
});

test("five wrong passwords, then even the right one waits", async () => {
    await seedWorkspace(db, "Five", "five@example.test");
    await guessWrong("five@example.test", 5);
    const refused = await signIn("five@example.test", PASSWORD);
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({
        error: "too_many_attempts",
        params: { minutes: 15 }
    });

    await letMinutesPass("five@example.test", 14);
    const almost = await signIn("five@example.test", PASSWORD);
    expect(await almost.json()).toEqual({
        error: "too_many_attempts",
        params: { minutes: 1 }
    });

    await letMinutesPass("five@example.test", 15);
    expect((await signIn("five@example.test", PASSWORD)).status).toBe(200);
});

test("the wait doesn't say whether an account exists", async () => {
    await seedWorkspace(db, "Real", "real@example.test");
    await guessWrong("real@example.test", 5);
    await guessWrong("unreal@example.test", 5);
    const real = await signIn("real@example.test", "wrong");
    const unreal = await signIn("unreal@example.test", "wrong");
    expect(real.status).toBe(429);
    expect(unreal.status).toBe(429);
    expect(await unreal.json()).toEqual(await real.json());
});

test("a stranger's wrong passwords block their own address, not the person's", async () => {
    await seedWorkspace(db, "Victim", "victim@example.test");
    await guessWrong("victim@example.test", 5, ELSEWHERE);
    expect((await signIn("victim@example.test", PASSWORD, ELSEWHERE)).status).toBe(429);
    expect((await signIn("victim@example.test", PASSWORD, HOME)).status).toBe(200);
    // Signing in at home gives the stranger no new tries.
    expect((await signIn("victim@example.test", "wrong", ELSEWHERE)).status).toBe(429);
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
    for (const email of ["parallel@example.test", "no-account@example.test"]) {
        const responses = await Promise.all(
            Array.from({ length: 20 }, () => signIn(email, "wrong"))
        );
        const statuses = responses.map((res) => res.status).sort();
        expect(statuses).toEqual([...Array(5).fill(401), ...Array(15).fill(429)]);
    }
});

test("locked is told only to someone with the right password", async () => {
    const { owner } = await seedWorkspace(db, "Locked", "locked@example.test");
    await db.run(sql`UPDATE workspaces_users SET locked_at = ${Date.now()} WHERE id = ${owner.id}`);
    const wrong = await signIn("locked@example.test", "wrong");
    expect(await wrong.json()).toMatchObject({ error: "invalid_credentials" });
    const right = await signIn("locked@example.test", PASSWORD);
    expect(right.status).toBe(403);
    expect(await right.json()).toMatchObject({ error: "locked" });
    expect(right.headers.get("set-cookie")).toBeNull();
});

test("a person with no workspace answers like a wrong password", async () => {
    await seedPerson(db, "alone@example.test");
    const right = await signIn("alone@example.test", PASSWORD);
    const wrong = await signIn("alone@example.test", "wrong");
    expect(right.status).toBe(401);
    expect(await right.json()).toMatchObject({ error: "invalid_credentials" });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toMatchObject({ error: "invalid_credentials" });
});

test("signing out clears the cookie", async () => {
    const res = await send(d1, "POST", "/api/identity/sign-out");
    expect(res.headers.get("set-cookie")).toMatch(/^session=;.*Max-Age=0/);
});

test("a body that isn't an email and a password is refused", async () => {
    expect((await signIn("not an email", PASSWORD)).status).toBe(400);
    const tooLong = `someone@${`${"d".repeat(60)}.`.repeat(4)}test`;
    expect(tooLong.length).toBeGreaterThan(254);
    expect((await signIn(tooLong, PASSWORD)).status).toBe(400);
});
