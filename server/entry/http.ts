import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { billingRouter } from "#server/modules/billing/api/index.ts";
import { guard, identityRouter, pub } from "#server/modules/identity/api/index.ts";
import { marketingRouter } from "#server/modules/marketing/api/index.ts";
import { membershipRouter } from "#server/modules/membership/api/index.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

// Where the modules meet. The guard covers everything under /api, and refuses a route that
// doesn't say who may call it.
export const app = new Hono<AppEnv>()
    .use("/api/*", guard)
    .get("/api/health", pub(), (c) => c.json({ ok: true }))
    .route("/api/identity", identityRouter)
    .route("/api/subscriptions", billingRouter)
    .route("/api/teams", membershipRouter)
    .route("/api/marketing-emails", marketingRouter);

// What the web client knows about the server.
export type AppType = typeof app;

app.notFound((c) => ErrUtil.json(c, { error: ErrUtil.NOT_FOUND }, 404));

// Only bugs and outages get here. A failure the business knows about is returned, not thrown.
app.onError((error, c) => {
    console.error(error);
    return ErrUtil.json(c, { error: ErrUtil.INTERNAL }, 500);
});
