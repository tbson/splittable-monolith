import { handleSchedule } from "#server/entry/cron.ts";
import { app } from "#server/entry/http.ts";
import { handleEvents } from "#server/entry/queue.ts";
import type { AppEvent, Env } from "./env.ts";

// What Cloudflare starts. It hands over to entry/, and decides nothing.
export default {
    fetch: app.fetch,
    queue: handleEvents,
    scheduled: (_controller, env) => handleSchedule(env)
} satisfies ExportedHandler<Env, AppEvent>;
