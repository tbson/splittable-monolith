// Two workspaces in the local database, to sign in to and to try to look from one into the other.
// Usage: bun run db:seed (after db:migrate)
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { openDb } from "#server/db/client.ts";
import { users } from "#server/modules/identity/schema/index.ts";
import { PASSWORD, seedMember, seedWorkspace } from "#server/test/seed.ts";

const miniflare = new Miniflare(
    convertV4MiniflareOptions({
        // The data that `bun run dev` and `bun run db:migrate` use.
        resourcePersistencePath: new URL("../.cloudflare/state/v3", import.meta.url).pathname,
        modules: true,
        script: "export default { fetch() { return new Response(null); } }",
        compatibilityDate: "2026-11-27",
        d1Databases: { DB: "00000000-0000-4000-8000-000000000001" }
    })
);
try {
    const db = openDb((await miniflare.getD1Database("DB")) as unknown as D1Database);
    if (await db.select().from(users).get()) {
        console.log("The database already has people in it. Nothing was changed.");
    } else {
        const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
        await seedMember(db, acme.tenantId, "user@acme.test", "USER");
        const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
        console.log(`Acme:   owner@acme.test, user@acme.test (subscription ${acme.subscriptionId})`);
        console.log(`Globex: owner@globex.test (subscription ${globex.subscriptionId})`);
        console.log(`Everyone's password: ${PASSWORD}`);
    }
} finally {
    await miniflare.dispose();
}
