import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { billingRouter } from "#server/modules/billing/api/index.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

// Where the modules meet. Sign-in doesn't exist yet, so nothing sets `member`, and every
// guarded route answers 401.
export const app = new Hono<AppEnv>()
    .get("/api/health", (c) => c.json({ ok: true }))
    .route("/api/subscriptions", billingRouter);

app.notFound((c) => ErrUtil.json(c, ErrUtil.NOT_FOUND, 404));

// Only bugs and outages get here. A failure the business knows about is returned, not thrown.
app.onError((error, c) => {
    console.error(error);
    return ErrUtil.json(c, ErrUtil.INTERNAL, 500);
});
