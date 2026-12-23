import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { findCampaign } from "#server/modules/marketing/internal/send-repo.ts";
import { send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { firstWorkspaceSql } from "./first-workspace.ts";

const d1 = await startTestD1();

async function run(sql: string) {
    await d1.batch(sql.split(";\n").map((statement) => d1.prepare(statement)));
}

test("the first owner can sign in, has a subscription, and the win-back campaign exists", async () => {
    await run(await firstWorkspaceSql("O'Brien@example.test", "a-long-password", new Date()));
    const signIn = await send(d1, "POST", "/api/identity/sign-in", {
        body: { email: "o'brien@example.test", password: "a-long-password" }
    });
    expect(signIn.status).toBe(200);
    const cookie = signIn.headers.get("set-cookie")!.split(";")[0]!;
    const me = await send(d1, "GET", "/api/identity/me", { cookie });
    expect(await me.json()).toMatchObject({ role: "OWNER", workspace: "My workspace" });
    const list = await send(d1, "GET", "/api/subscriptions", { cookie });
    expect(await list.json()).toMatchObject({ subscriptions: [{ status: "active" }] });
    expect(await findCampaign(openDb(d1), "winback")).toBeDefined();
});
