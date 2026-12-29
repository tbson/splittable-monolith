import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./server/index.ts" with { type: "cf-worker" };

// The emulator names its data file after this id, so don't change it (package.json's db:migrate
// uses it too).
const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000001";
// To deploy, put your own database's id here. See "Deploy it" in README.md.
const REMOTE_D1_ID = "";

function d1IdFor(mode: string | undefined) {
    if (mode !== "production") return LOCAL_D1_ID;
    return REMOTE_D1_ID;
}

export default defineConfig(({ mode }) => ({
    worker: {
        name: "splittable-monolith",
        compatibilityDate: "2026-11-27",
        entrypoint,
        // web/ is built by Vite and served as files. Only the API reaches our code.
        assets: { runWorkerFirst: ["/api/*"] },
        triggers: [
            // One message at a time, so an event doesn't wait for others to fill a batch.
            triggers.queue({ name: "splittable-monolith-events", maxBatchSize: 1 }),
            // The sweep: pays recorded refunds, and finds what a lost message left behind.
            triggers.scheduled({ schedule: "*/5 * * * *" })
        ],
        env: {
            DB: bindings.d1({ name: "splittable-monolith", id: d1IdFor(mode) }),
            EVENTS: bindings.queue({ name: "splittable-monolith-events" }),
            // Signs the session cookie. Locally from .dev.vars, deployed from .prod.vars.
            SESSION_SECRET: bindings.secret(),
            // Marketing's own Worker, and the workspaces that it acts for (server/entry/marketing.ts).
            MARKETING: bindings.worker({ worker: "splittable-monolith-marketing" }),
            MARKETING_WORKSPACES: bindings.text("")
        }
    }
}));
