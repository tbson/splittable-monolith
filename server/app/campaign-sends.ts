import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner } from "#server/modules/identity/api/index.ts";
import { marketingFor } from "./marketing.ts";

// The app stays the door: it knows who is signed in, and Marketing never has to.
export const campaignSendsRouter = new Hono<AppEnv>().get("/", owner(), async (c) => {
    const { tenantId } = c.get("member")!; // owner()
    return c.json({ sends: await marketingFor(c.env, tenantId).listSends(tenantId) }, 200);
});
