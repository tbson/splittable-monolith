import { sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { expect, test } from "vitest";
import { app } from "#server/entry/http.ts";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { signSession } from "#server/modules/identity/internal/session.ts";
import { cookieOf, SECRET, send, sendAsApp, testEnv, tokenOf } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedWorkspace } from "#server/test/seed.ts";
import { accessByEndpoint } from "./access.ts";
import { guard, owner, pub, signedIn } from "./index.ts";

const d1 = await startTestD1();
const db = openDb(d1);

let workspaces = 0;
async function newOwner() {
    workspaces += 1;
    return (await seedWorkspace(db, "Any", `guard${workspaces}@example.test`)).owner;
}

function me(cookie: string) {
    return send(d1, "GET", "/api/identity/me", { cookie });
}

test("every route says who may call it", () => {
    const routes = app.routes.filter((route) => route.path !== "/api/*");
    const access = accessByEndpoint(routes);
    expect(access.size).toBeGreaterThan(4);
    expect([...access].filter(([, who]) => who === "unmarked")).toEqual([]);
    // The guard covers /api only, so a route anywhere else would be a door it doesn't watch.
    expect(routes.filter((route) => !route.path.startsWith("/api/"))).toEqual([]);
});

// A tiny app with the real guard, and doors that shouldn't open.
const open = (c: Context) => c.text("opened");
const unmarked = new Hono<AppEnv>().use(async (_c, next) => next());
const DOORS: [name: string, routes: Hono<AppEnv>, status: number][] = [
    ["a public route", new Hono<AppEnv>().get("/x", pub(), open), 200],
    ["a route with no marker", new Hono<AppEnv>().get("/x", open), 403],
    ["an .all() route with no marker", new Hono<AppEnv>().all("/x", open), 403],
    ["an .all() route for owners", new Hono<AppEnv>().all("/x", owner(), open), 401],
    ["a route for members", new Hono<AppEnv>().get("/x", signedIn(), open), 401],
    [
        "a public route, when a closed one matches too",
        new Hono<AppEnv>().get("/x", pub(), open).get("/:id", owner(), open),
        401
    ],
    ["a public route under unmarked middleware", unmarked.get("/x", pub(), open), 403],
    ["no route at all", new Hono<AppEnv>(), 404]
];
test.each(DOORS)("with no session: %s", async (_name, routes, status) => {
    const tiny = new Hono<AppEnv>().use("*", guard).route("/", routes);
    expect((await tiny.request("/x", {}, testEnv(d1))).status).toBe(status);
});

test("a forged or expired session is no session", async () => {
    const member = await newOwner();
    const session = { memberId: member.id, workspaceId: member.workspaceId };
    const forged = await signSession(session, "another-secret", new Date());
    const expired = await signSession(session, SECRET, new Date("2020-01-01T00:00:00Z"));
    expect((await me(await cookieOf(member))).status).toBe(200);
    expect((await me(`session=${forged}`)).status).toBe(401);
    expect((await me(`session=${expired}`)).status).toBe(401);
});

test("locking or removing a member takes effect at once", async () => {
    const member = await newOwner();
    const cookie = await cookieOf(member);
    await db.run(sql`UPDATE workspaces_users SET locked_at = ${Date.now()} WHERE id = ${member.id}`);
    expect((await me(cookie)).status).toBe(403);
    await db.run(sql`DELETE FROM workspaces_users WHERE id = ${member.id}`);
    expect((await me(cookie)).status).toBe(401);
});

test("another site can't use your cookie", async () => {
    const cookie = await cookieOf(await newOwner());
    const path = "/api/subscriptions/999999/cancel";
    const res = await send(d1, "POST", path, { cookie, origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "other_site" });
    expect((await send(d1, "POST", path, { cookie })).status).toBe(404); // from our own pages
});

test("a token in the header needs no origin, because no browser adds it by itself", async () => {
    const token = await tokenOf(await newOwner());
    const path = "/api/subscriptions/999999/cancel";
    expect((await sendAsApp(d1, "POST", path, { token })).status).toBe(404);
});

test("a bad header isn't saved by a good cookie", async () => {
    const cookie = await cookieOf(await newOwner());
    const path = "/api/subscriptions/999999/cancel";
    expect((await sendAsApp(d1, "POST", path, { token: "forged", cookie })).status).toBe(401);
    expect((await sendAsApp(d1, "POST", path, { cookie })).status).toBe(403); // the cookie alone
});
