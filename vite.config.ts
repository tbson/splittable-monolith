import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { marketingWorker } from "./marketing/cloudflare.config.ts";

// Marketing's Worker runs beside the app in development. It is deployed on its own.
const marketing = {
    config: { ...marketingWorker("development"), entrypoint: "./marketing/index.ts" },
    devOnly: true
};

export default defineConfig({
    // Tests run in Node, and start D1 themselves (server/test/db.ts).
    plugins: process.env.VITEST ? [] : [react(), cloudflare({ auxiliaryWorkers: [marketing] })]
});
