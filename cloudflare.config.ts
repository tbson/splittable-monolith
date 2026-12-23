import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./server/index.ts" with { type: "cf-worker" };

export default defineConfig({
    worker: {
        name: "splittable-monolith",
        compatibilityDate: "2026-11-27",
        entrypoint,
        triggers: [
            // One message at a time, so an event doesn't wait for others to fill a batch.
            triggers.queue({ name: "splittable-monolith-events", maxBatchSize: 1 }),
            // The sweep: finds what a lost message left behind.
            triggers.scheduled({ schedule: "*/5 * * * *" })
        ],
        env: {
            // Local only for now. The emulator names its data file after this id, so don't change it
            // (package.json's db:migrate uses it too).
            DB: bindings.d1({ name: "splittable-monolith", id: "00000000-0000-4000-8000-000000000001" }),
            EVENTS: bindings.queue({ name: "splittable-monolith-events" }),
            // Signs the session cookie. Locally it comes from .dev.vars.
            SESSION_SECRET: bindings.secret()
        }
    }
});
