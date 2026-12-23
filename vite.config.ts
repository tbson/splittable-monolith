import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    // Tests run in Node, and start D1 themselves (server/test/db.ts).
    plugins: process.env.VITEST ? [] : [react(), cloudflare()]
});
