import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./server/index.ts" with { type: "cf-worker" };

export default defineConfig({
    worker: {
        name: "splittable-monolith",
        compatibilityDate: "2026-11-27",
        entrypoint,
        env: {
            // Local only for now. The emulator names its data file after this id, so don't change it
            // (package.json's db:migrate uses it too).
            DB: bindings.d1({ name: "splittable-monolith", id: "00000000-0000-4000-8000-000000000001" }),
            // Signs the session cookie. Locally it comes from .dev.vars.
            SESSION_SECRET: bindings.secret()
        }
    }
});
