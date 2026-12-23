import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
    // Tests run in Node, and start D1 themselves (server/test/db.ts).
    plugins: process.env.VITEST ? [] : [cloudflare()]
});
