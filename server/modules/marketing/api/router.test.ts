import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";
import { sendWinbackAction } from "#server/modules/marketing/api/action/send-winback/index.ts";

const d1 = await startTestD1();
const db = openDb(d1);

// Two email services: one that works, and one that is down.
const works = { sendEmail: async () => {} };
const isDown = {
    sendEmail: async () => {
        throw new Error("the email service is down");
    }
};

async function listEmailsAs(person: { id: number; workspaceId: number }) {
    return send(d1, "GET", "/api/marketing-emails", { cookie: await cookieOf(person) });
}

test("an owner sees the emails of their own workspace, sent or not", async () => {
    const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
    const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
    expect(await (await listEmailsAs(acme.owner)).json()).toEqual({ emails: [] });

    const now = new Date();
    await sendWinbackAction(db, acme, now, works);
    await expect(sendWinbackAction(db, globex, now, isDown)).rejects.toThrow("the email service is down");

    const subject = "Your subscription has ended";
    expect(await (await listEmailsAs(acme.owner)).json()).toMatchObject({
        emails: [{ subject, sentAt: now.toISOString() }]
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

test("the same win-back twice: one email, to the owner", async () => {
    const workspace = await seedWorkspace(db, "Umbrella", "owner@umbrella.test");
    const now = new Date();
    const recipients: string[][] = [];
    const sendEmail = async ({ to }: { to: string[] }) => void recipients.push(to);
    expect(await sendWinbackAction(db, workspace, now, { sendEmail })).toBe("sent");
    expect(await sendWinbackAction(db, workspace, now, { sendEmail })).toBe("already_sent");
    expect(recipients).toEqual([["owner@umbrella.test"]]);
});

test("an email that fails is sent by the next try", async () => {
    const workspace = await seedWorkspace(db, "Soylent", "owner@soylent.test");
    const now = new Date();
    await expect(sendWinbackAction(db, workspace, now, isDown)).rejects.toThrow("is down");
    expect(await sendWinbackAction(db, workspace, now, works)).toBe("sent");
});

test("without the template, the event fails and is tried again later", async () => {
    const empty = openDb(await startTestD1());
    const workspace = await seedWorkspace(empty, "Hooli", "owner@hooli.test");
    await empty.run(sql`DELETE FROM email_templates`);
    await expect(sendWinbackAction(empty, workspace, new Date())).rejects.toThrow("winback");
});
