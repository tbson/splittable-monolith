import { defineConfig } from "drizzle-kit";

// Each module owns its tables, in its own schema/ folder.
export default defineConfig({
    dialect: "sqlite",
    schema: "./server/modules/*/schema/*.ts",
    out: "./server/migrations"
});
