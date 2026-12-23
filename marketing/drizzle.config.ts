import { defineConfig } from "drizzle-kit";

// Marketing's own database holds Marketing's tables only.
export default defineConfig({
    dialect: "sqlite",
    schema: "./server/modules/marketing/schema/*.ts",
    out: "./marketing/migrations"
});
