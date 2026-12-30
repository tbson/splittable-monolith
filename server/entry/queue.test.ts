import { sql } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import type { AppEvent } from "#server/env.ts";
import { cookieOf, send, testEnv } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { batchOf, fakeQueue } from "#server/test/queue.ts";
import { seedMember, seedWorkspace } from "#server/test/seed.ts";
import { handleEvents } from "./queue.ts";

const d1 = await startTestD1();
const db = openDb(d1);

// The demo's emails are lines in the log.
const log = vi.spyOn(console, "log");
const errorLog = vi.spyOn(console, "error");
beforeEach(() => {
    log.mockReset();
    errorLog.mockReset();
});
function emails(): { key: string; to: string[] }[] {
    return log.mock.calls.filter(([kind]) => kind === "email").map(([, json]) => JSON.parse(json));
}

let workspaces = 0;
async function newWorkspace() {
    workspaces += 1;
    const ownerEmail = `owner${workspaces}@example.test`;
    const workspace = await seedWorkspace(db, `Workspace ${workspaces}`, ownerEmail);
    return { ...workspace, ownerEmail };
}

// A subscription cancelled through the route, and the event that this sent.
async function newCancellation() {
    const workspace = await newWorkspace();
    const { queue, sent } = fakeQueue();
    const path = `/api/subscriptions/${workspace.subscriptionId}/cancel`;
    const cookie = await cookieOf(workspace.owner);
    const res = await send(d1, "POST", path, { cookie, env: { EVENTS: queue } });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    return { ...workspace, event: sent[0]! };
}

async function deliver(...events: AppEvent[]) {
    const { batch, answers } = batchOf(...events);
    await handleEvents(batch, testEnv(d1));
    return answers;
}

function marketingEmailsOf(subscriptionId: number) {
    return db.all<{ id: number; workspaceId: number; sentAt: number | null }>(sql`
        SELECT id, workspace_id AS workspaceId, sent_at AS sentAt
        FROM marketing_emails
        WHERE subscription_id = ${subscriptionId}
    `);
}

async function isAnnounced(subscriptionId: number) {
    const row = await db.get<{ announcedAt: number | null }>(sql`
        SELECT cancel_announced_at AS announcedAt
        FROM subscriptions
        WHERE id = ${subscriptionId}
    `);
    return row.announcedAt !== null;
}

test("a cancelled subscription brings one win-back email to the workspace's owners", async () => {
    await newWorkspace(); // someone else's, who must not hear of it
    const { workspaceId, subscriptionId, ownerEmail, event } = await newCancellation();
    await seedMember(db, workspaceId, "second-owner@example.test", "OWNER");
    await seedMember(db, workspaceId, "just-a-user@example.test", "USER");
    const locked = await seedMember(db, workspaceId, "locked-owner@example.test", "OWNER");
    await db.run(sql`UPDATE workspaces_users SET locked_at = ${Date.now()} WHERE id = ${locked.id}`);

    expect(await isAnnounced(subscriptionId)).toBe(false);
    expect(await deliver(event)).toEqual(["ack"]);
    expect(emails()).toMatchObject([{ to: [ownerEmail, "second-owner@example.test"] }]);
    expect(await marketingEmailsOf(subscriptionId)).toMatchObject([{ workspaceId, sentAt: expect.any(Number) }]);
    expect(await isAnnounced(subscriptionId)).toBe(true);
});

test("the same event again sends nothing", async () => {
    const { subscriptionId, event } = await newCancellation();
    expect(await deliver(event, event)).toEqual(["ack", "ack"]);
    expect(await deliver(event)).toEqual(["ack"]);
    expect(emails()).toHaveLength(1);
    expect(await marketingEmailsOf(subscriptionId)).toHaveLength(1);
});

test("the same event ten times at once: one record, and every email has its key", async () => {
    const { subscriptionId, event } = await newCancellation();
    const answers = await Promise.all(Array.from({ length: 10 }, () => deliver(event)));
    expect(answers.flat()).toEqual(Array(10).fill("ack"));
    const [record, ...others] = await marketingEmailsOf(subscriptionId);
    expect(others).toEqual([]);
    const keys = new Set(emails().map((email) => email.key));
    expect([...keys]).toEqual([`marketing-email-${record!.id}`]);
});

test("an email that fails is tried again, and doesn't stop the next message", async () => {
    const first = await newCancellation();
    const second = await newCancellation();
    log.mockImplementationOnce(() => {
        throw new Error("the email service is down");
    });
    expect(await deliver(first.event, second.event)).toEqual(["retry", "ack"]);
    expect(await marketingEmailsOf(first.subscriptionId)).toMatchObject([{ sentAt: null }]);
    expect(await isAnnounced(first.subscriptionId)).toBe(false);
    expect(await isAnnounced(second.subscriptionId)).toBe(true);

    log.mockClear();
    expect(await deliver(first.event)).toEqual(["ack"]);
    expect(emails()).toMatchObject([{ to: [first.ownerEmail] }]);
    expect(await marketingEmailsOf(first.subscriptionId)).toHaveLength(1);
    expect(await isAnnounced(first.subscriptionId)).toBe(true);
});

test("an unknown event is dropped, because trying again wouldn't help", async () => {
    const event = { type: "something.else" } as unknown as AppEvent;
    expect(await deliver(event)).toEqual(["ack"]);
    expect(errorLog).toHaveBeenCalledOnce();
});
