import { openDb } from "#server/db/client.ts";
import type { Env } from "#server/env.ts";
import { announceCancellations } from "#server/modules/billing/api/task/announce-cancellations.ts";
import { payRefunds } from "#server/modules/billing/api/task/pay-refunds.ts";
import { forgetWrongPasswords } from "#server/modules/identity/api/task/forget-wrong-passwords.ts";
import { syncMarketing } from "./marketing.ts";

// Every 5 minutes (cloudflare.config.ts): pays the recorded refunds, sweeps for events that were
// lost, forgets old wrong passwords, then runs the sync that keeps both sides of Marketing in step.
export async function handleSchedule(env: Env) {
    const db = openDb(env.DB);
    await payRefunds(db);
    await announceCancellations(db, env.EVENTS, new Date());
    await forgetWrongPasswords(db, new Date());
    await syncMarketing(env);
}
