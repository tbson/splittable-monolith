import { openDb } from "#server/db/client.ts";
import type { Env } from "#server/env.ts";
import { announceCancellations } from "#server/modules/billing/api/index.ts";
import { syncMarketing } from "./marketing.ts";

// Every 5 minutes (cloudflare.config.ts): the sweep for events that were lost, then the sync that
// keeps both sides of Marketing in step.
export async function handleSchedule(env: Env) {
    await announceCancellations(openDb(env.DB), env.EVENTS, new Date());
    await syncMarketing(env);
}
