import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedCampaign } from "#server/test/seed.ts";
import { sendWinback } from "./index.ts";

const db = openDb(await startTestD1());
await seedCampaign(db);

// Two email services: one that works, and one that is down.
const works = { sendEmail: async () => {} };
const isDown = {
    sendEmail: async () => {
        throw new Error("the email service is down");
    }
};

test("the same win-back twice: one email, to the owner", async () => {
    const input = { workspaceId: 1, subscriptionId: 11, to: ["owner@umbrella.test"] };
    const now = new Date();
    const recipients: string[][] = [];
    const sendEmail = async ({ to }: { to: string[] }) => void recipients.push(to);
    expect(await sendWinback(db, input, now, { sendEmail })).toBe("sent");
    expect(await sendWinback(db, input, now, { sendEmail })).toBe("already_sent");
    expect(recipients).toEqual([["owner@umbrella.test"]]);
});

test("an email that fails is sent by the next try", async () => {
    const input = { workspaceId: 2, subscriptionId: 12, to: ["owner@soylent.test"] };
    const now = new Date();
    await expect(sendWinback(db, input, now, isDown)).rejects.toThrow("is down");
    expect(await sendWinback(db, input, now, works)).toBe("sent");
});
