import { expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import { openMarketing } from "#server/modules/marketing/api/index.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";

const d1 = await startTestD1();
const db = openDb(d1);
const log = vi.spyOn(console, "log").mockImplementation(() => {});

async function listEmailsAs(person: { id: number; workspaceId: number }) {
    return send(d1, "GET", "/api/marketing-emails", { cookie: await cookieOf(person) });
}

test("an owner sees the emails of their own workspace, sent or not", async () => {
    const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
    const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
    expect(await (await listEmailsAs(acme.owner)).json()).toEqual({ emails: [] });

    const marketing = openMarketing(d1);
    await marketing.sendWinback({ ...acme, to: ["owner@acme.test"] });
    log.mockImplementationOnce(() => {
        throw new Error("the email service is down");
    });
    const failing = marketing.sendWinback({ ...globex, to: ["owner@globex.test"] });
    await expect(failing).rejects.toThrow("the email service is down");

    const subject = "Your subscription has ended";
    expect(await (await listEmailsAs(acme.owner)).json()).toMatchObject({
        emails: [{ subject, sentAt: expect.any(String) }]
    });
    expect(await (await listEmailsAs(globex.owner)).json()).toMatchObject({
        emails: [{ subject, sentAt: null }]
    });
});

test("someone who isn't an owner is refused", async () => {
    const { workspaceId } = await seedWorkspace(db, "Initech", "owner@initech.test");
    const user = await seedMember(db, workspaceId, "user@initech.test", "USER");
    expect((await listEmailsAs(user)).status).toBe(403);
});
