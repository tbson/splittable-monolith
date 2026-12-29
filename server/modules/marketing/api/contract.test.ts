import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { campaigns } from "#server/modules/marketing/schema/index.ts";
import { startMarketingWorker, startTestD1 } from "#server/test/db.ts";
import { seedCampaign } from "#server/test/seed.ts";
import { openMarketing } from "./index.ts";

// What the app relies on when it asks Marketing. The same promises, kept by the module in this
// process and by the Worker.
const here = await startTestD1();
const worker = await startMarketingWorker();
const sides = [
    { name: "in this process", marketing: openMarketing(here), db: openDb(here) },
    { name: "in its own Worker", marketing: worker.marketing, db: openDb(worker.d1) }
];
for (const { db } of sides) await seedCampaign(db);

const to = ["owner@acme.test"];

test.each(sides)("$name: an email is sent once, and its workspace sees it", async ({ marketing }) => {
    const acme = { workspaceId: 1, subscriptionId: 11, to };
    expect(await marketing.sendWinback(acme)).toBe("sent");
    expect(await marketing.sendWinback(acme)).toBe("already_sent");
    expect(await marketing.listSends(1)).toEqual([
        {
            id: expect.any(Number),
            subject: "Your subscription has ended",
            createdAt: expect.any(Date),
            sentAt: expect.any(Date)
        }
    ]);
    expect(await marketing.listSends(2)).toEqual([]);
});

test.each(sides)("$name: without an owner to write to, nothing is recorded", async ({ marketing }) => {
    const input = { workspaceId: 3, subscriptionId: 13, to: [] };
    expect(await marketing.sendWinback(input)).toBe("no_recipient");
    expect(await marketing.listSends(3)).toEqual([]);
});

test.each(sides)("$name: without the campaign's row it fails, to be tried again", async ({ marketing, db }) => {
    await db.update(campaigns).set({ key: "renamed" });
    const input = { workspaceId: 4, subscriptionId: 14, to };
    // A function, because the test's line to the Worker throws at once instead of rejecting.
    await expect(async () => marketing.sendWinback(input)).rejects.toThrow("winback");
    await db.update(campaigns).set({ key: "winback" });
});

test.each(sides)("$name: a copy can be taken in twice, and keeps what was sent", async ({ marketing }) => {
    const send = { campaignKey: "winback", workspaceId: 5, subscriptionId: 15, createdAt: new Date(1000) };
    const copyWith = (sentAt: Date | null) => ({ campaigns: [], sends: [{ ...send, sentAt }] });
    await marketing.importCopy(copyWith(null));
    await marketing.importCopy(copyWith(new Date(2000)));
    await marketing.importCopy(copyWith(null)); // an older copy, arriving late
    expect(await marketing.listSends(5)).toMatchObject([{ sentAt: new Date(2000) }]);
    const { sends } = await marketing.exportCopy();
    expect(sends).toContainEqual({ ...send, sentAt: new Date(2000) });
});
