import { app } from "#server/app/app.ts";
import { handleEvents } from "#server/app/events.ts";
import { syncMarketing } from "#server/app/marketing.ts";
import { openDb } from "#server/db/client.ts";
import { announceCancellations } from "#server/modules/billing/api/index.ts";
import type { AppEvent, Env } from "./env.ts";

// The Worker's entry points. They connect, and decide nothing.
export default {
    fetch: app.fetch,
    // A message from the queue.
    queue: handleEvents,
    // Every 5 minutes (cloudflare.config.ts).
    scheduled: async (_controller, env) => {
        await announceCancellations(openDb(env.DB), env.EVENTS, new Date());
        await syncMarketing(env);
    }
} satisfies ExportedHandler<Env, AppEvent>;
