import { openDb } from "#server/db/client.ts";
import type { Env } from "#server/env.ts";
import { announceCancellationsAction } from "#server/modules/billing/api/action/announcement/announce-cancellations/index.ts";
import { payRefundsAction } from "#server/modules/billing/api/action/cancellation/pay-refunds/index.ts";
import { forgetWrongPasswordsAction } from "#server/modules/identity/api/action/forget-wrong-passwords/index.ts";
import { syncMarketing } from "./marketing.ts";

// Every 5 minutes (cloudflare.config.ts): pays the recorded refunds, sweeps for events that were
// lost, forgets old wrong passwords, then runs the sync that keeps both sides of Marketing in step.
export async function handleSchedule(env: Env) {
    const db = openDb(env.DB);
    await payRefundsAction(db);
    await announceCancellationsAction(db, env.EVENTS, new Date());
    await forgetWrongPasswordsAction(db, new Date());
    await syncMarketing(env);
}
