import { existsSync, readdirSync, readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll } from "vitest";

const MIGRATIONS = new URL("../migrations/", import.meta.url);

// The engine that production uses, in memory, built from the real migration files. A test that needs
// a new column stays red until its migration exists.
// Call it once at the top of a test file. Each test makes its own workspace.
export async function startTestD1(): Promise<D1Database> {
    const files = existsSync(MIGRATIONS)
        ? readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()
        : [];
    if (files.length === 0) {
        throw new Error("No migrations yet. Run: bun run db:makemigrations --name init");
    }
    const miniflare = new Miniflare(
        convertV4MiniflareOptions({
            modules: true,
            script: "export default { fetch() { return new Response(null); } }",
            compatibilityDate: "2026-11-27",
            d1Databases: ["DB"]
        })
    );
    afterAll(() => miniflare.dispose());
    const d1 = (await miniflare.getD1Database("DB")) as unknown as D1Database;
    for (const file of files) {
        const statements = readFileSync(new URL(file, MIGRATIONS), "utf8").split(
            "--> statement-breakpoint"
        );
        await d1.batch(statements.map((statement) => d1.prepare(statement)));
    }
    return d1;
}
