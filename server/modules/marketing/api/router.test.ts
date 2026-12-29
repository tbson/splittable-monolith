import { expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import { campaigns } from "#server/modules/marketing/schema/index.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";
import { sendWinback } from "./index.ts";

const d1 = await startTestD1();
const db = openDb(d1);
const log = vi.spyOn(console, "log").mockImplementation(() => {});

async function listSendsAs(person: { id: number; workspaceId: number }) {
    return send(d1, "GET", "/api/campaign-sends", { cookie: await cookieOf(person) });
}

test("an owner sees the emails of their own workspace, sent or not", async () => {
    const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
    const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
    expect(await (await listSendsAs(acme.owner)).json()).toEqual({ sends: [] });

    const now = new Date();
    await sendWinback(db, acme, now);
    log.mockImplementationOnce(() => {
        throw new Error("the email service is down");
    });
    await expect(sendWinback(db, globex, now)).rejects.toThrow("the email service is down");

    const subject = "Your subscription has ended";
    expect(await (await listSendsAs(acme.owner)).json()).toMatchObject({
        sends: [{ subject, sentAt: now.toISOString() }]
    });
    expect(await (await listSendsAs(globex.owner)).json()).toMatchObject({
        sends: [{ subject, sentAt: null }]
    });
});

test("someone who isn't an owner is refused", async () => {
    const { workspaceId } = await seedWorkspace(db, "Initech", "owner@initech.test");
    const user = await seedMember(db, workspaceId, "user@initech.test", "USER");
    expect((await listSendsAs(user)).status).toBe(403);
});

test("without the campaign's row, the event fails and is tried again later", async () => {
    const empty = openDb(await startTestD1());
    const workspace = await seedWorkspace(empty, "Hooli", "owner@hooli.test");
    await empty.delete(campaigns);
    await expect(sendWinback(empty, workspace, new Date())).rejects.toThrow("winback");
});
