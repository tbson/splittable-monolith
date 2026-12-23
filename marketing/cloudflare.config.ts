import { bindings, defineConfig } from "cf/config";

const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000002";
// To deploy, put the id of Marketing's own database here.
const REMOTE_D1_ID = "";

// vite.config.ts uses it too, to run this Worker beside the app in `bun run dev`.
export function marketingWorker(mode: string | undefined) {
    return {
        name: "splittable-monolith-marketing",
        compatibilityDate: "2026-11-27",
        entrypoint: "./index.ts",
        workersDev: false,
        env: {
            DB: bindings.d1({
                name: "splittable-monolith-marketing",
                id: mode === "production" ? REMOTE_D1_ID : LOCAL_D1_ID
            })
        }
    };
}

export default defineConfig(({ mode }) => ({ worker: marketingWorker(mode) }));
