import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { testEnv } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedPerson } from "#server/test/seed.ts";
import { handleSchedule } from "./cron.ts";

const d1 = await startTestD1();
const db = openDb(d1);

const HOUR = 60 * 60 * 1000;

async function seedFailures(email: string, hoursAgo: number) {
    await db.run(sql`
        INSERT INTO sign_in_failures (email, failed_count, last_failed_at)
        VALUES (${email}, 5, ${Date.now() - hoursAgo * HOUR})
    `);
}

test("wrong passwords are forgotten after 24 quiet hours, with or without an account", async () => {
    await seedPerson(db, "real@example.test");
    await seedFailures("real@example.test", 24);
    await seedFailures("nobody@example.test", 24);
    await seedFailures("recent@example.test", 23);
    await handleSchedule(testEnv(d1));
    const left = await db.all<{ email: string }>(sql`SELECT email FROM sign_in_failures`);
    expect(left).toEqual([{ email: "recent@example.test" }]);
});
