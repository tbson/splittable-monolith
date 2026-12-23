import { app } from "#server/app/app.ts";
import { handleEvents } from "#server/app/events.ts";
import { openDb } from "#server/db/client.ts";
import { announceCancellations } from "#server/modules/billing/api/index.ts";
import type { AppEvent, Env } from "./env.ts";

// The Worker's entry points. They connect, and decide nothing.
export default {
    fetch: app.fetch,
    // A message from the queue.
    queue: handleEvents,
    // Every 5 minutes (cloudflare.config.ts).
    scheduled: (_controller, env) =>
        announceCancellations(openDb(env.DB), env.EVENTS, new Date())
} satisfies ExportedHandler<Env, AppEvent>;
