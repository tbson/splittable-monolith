import { openDb } from "#server/db/client.ts";
import type { Env } from "#server/env.ts";
import { announceCancellations } from "#server/modules/billing/api/index.ts";

// Every 5 minutes (cloudflare.config.ts): the sweep for events that were lost.
export async function handleSchedule(env: Env) {
    await announceCancellations(openDb(env.DB), env.EVENTS, new Date());
}
