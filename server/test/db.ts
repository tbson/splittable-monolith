import { existsSync, readdirSync, readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { build } from "vite";
import { afterAll } from "vitest";
import type { Marketing } from "#server/modules/marketing/api/index.ts";

const MIGRATIONS = new URL("../migrations/", import.meta.url);
const MARKETING_MIGRATIONS = new URL("../../marketing/migrations/", import.meta.url);

// The engine that production uses, in memory, built from the real migration files. A test that needs
// a new column stays red until its migration exists.
// Call it once at the top of a test file. Each test makes its own workspace.
export async function startTestD1(): Promise<D1Database> {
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
    await migrate(d1, MIGRATIONS);
    return d1;
}

// Marketing's Worker as it is deployed: bundled, in a process of its own, with its own database.
// What goes in and out really crosses the line, so a value that can't travel fails here.
export async function startMarketingWorker(): Promise<{ marketing: Marketing; d1: D1Database }> {
    const bundle = await build({
        configFile: false,
        logLevel: "silent",
        build: {
            ssr: "marketing/index.ts",
            write: false,
            rolldownOptions: { external: ["cloudflare:workers"] }
        },
        ssr: { noExternal: true }
    });
    const [entry] = (bundle as { output: { code: string }[] }).output;
    const miniflare = new Miniflare(
        convertV4MiniflareOptions({
            modules: true,
            script: entry!.code,
            compatibilityDate: "2026-11-27",
            d1Databases: ["DB"]
        })
    );
    afterAll(() => miniflare.dispose());
    const d1 = (await miniflare.getD1Database("DB")) as unknown as D1Database;
    await migrate(d1, MARKETING_MIGRATIONS);
    return { marketing: (await miniflare.getWorker()) as unknown as Marketing, d1 };
}

async function migrate(d1: D1Database, folder: URL) {
    const files = existsSync(folder)
        ? readdirSync(folder).filter((name) => name.endsWith(".sql")).sort()
        : [];
    if (files.length === 0) throw new Error(`No migrations yet in ${folder.pathname}`);
    for (const file of files) {
        const statements = readFileSync(new URL(file, folder), "utf8").split(
            "--> statement-breakpoint"
        );
        await d1.batch(statements.map((statement) => d1.prepare(statement)));
    }
}
