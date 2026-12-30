import { beforeEach, expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import type { AppEvent, Env } from "#server/env.ts";
import { openMarketing } from "#server/modules/marketing/api/index.ts";
import { testEnv } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { batchOf } from "#server/test/queue.ts";
import { seedWorkspace } from "#server/test/seed.ts";
import { handleEvents } from "./queue.ts";
import { syncMarketing } from "./marketing.ts";

// The cutover, with Marketing on two databases at once. An email service drops a second email that
// has the same key, so the customer's inbox is what counts, and not how often we called it.

const log = vi.spyOn(console, "log");
beforeEach(() => void log.mockReset());

function inbox(): string[] {
    const emails = log.mock.calls.filter(([kind]) => kind === "email");
    const toByKey = new Map<string, string>();
    for (const [, json] of emails) {
        const { key, to } = JSON.parse(json);
        if (!toByKey.has(key)) toByKey.set(key, to[0]);
    }
    return [...toByKey.values()].sort();
}

async function startTwoSides() {
    const [oldSide, newSide] = await Promise.all([startTestD1(), startTestD1()]);
    const db = openDb(oldSide);
    const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
    const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
    const env: Env = { ...testEnv(oldSide), MARKETING: openMarketing(newSide) };
    await syncMarketing(env); // the templates
    return { env, acme, globex };
}

async function cancelled(env: Env, { workspaceId, subscriptionId }: { workspaceId: number; subscriptionId: number }) {
    const event: AppEvent = { type: "subscription.cancelled", workspaceId, subscriptionId };
    const { batch, answers } = batchOf(event);
    await handleEvents(batch, env);
    expect(answers).toEqual(["ack"]);
}

// Both sides number their rows 1, 2, 3. A key made from a row's id would give Globex's email the
// key of Acme's first one, so it is dropped, and give Acme's repeat a new key, so it is not.
test("during the cutover, every workspace gets its email once", async () => {
    const { env, acme, globex } = await startTwoSides();
    await cancelled(env, acme);
    // The flag turns before the next sync, and the queue delivers Acme's event again.
    env.MARKETING_WORKSPACES = "all";
    await cancelled(env, globex);
    await cancelled(env, acme);
    expect(inbox()).toEqual(["owner@acme.test", "owner@globex.test"]);
});

test("the sync brings both sides to the same rows, then finds nothing to do", async () => {
    const { env, acme, globex } = await startTwoSides();
    env.MARKETING_WORKSPACES = String(acme.workspaceId);
    await cancelled(env, acme);
    await cancelled(env, globex);
    expect(await syncMarketing(env)).toEqual({ toNew: 1, toOld: 1 });
    expect(await syncMarketing(env)).toEqual({ toNew: 0, toOld: 0 });

    // The way back: the old side already knows what the new one sent.
    env.MARKETING_WORKSPACES = "";
    log.mockClear();
    await cancelled(env, acme);
    expect(inbox()).toEqual([]);
});
