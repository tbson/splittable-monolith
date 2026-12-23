import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscriptionHandler } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { cancelSubscriptionVldt } from "#server/modules/billing/usecase/cancel-subscription/vldt.ts";
import { ownerOnly } from "#server/modules/identity/api/index.ts";

export const billingRouter = new Hono<AppEnv>().post(
    "/:id/cancel",
    ownerOnly(),
    cancelSubscriptionVldt,
    cancelSubscriptionHandler
);
