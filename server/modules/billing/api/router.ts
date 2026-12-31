import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscriptionAction } from "#server/modules/billing/api/action/cancellation/cancel-subscription/index.ts";
import { cancelSubscriptionVldt } from "#server/modules/billing/api/action/cancellation/cancel-subscription/vldt.ts";
import { listSubscriptionsAction } from "#server/modules/billing/api/action/list-subscriptions/index.ts";
import { owner, signedIn } from "#server/modules/identity/api/index.ts";

export const billingRouter = new Hono<AppEnv>()
    .get("/", signedIn(), listSubscriptionsAction)
    .post("/:id/cancel", owner(), cancelSubscriptionVldt, cancelSubscriptionAction);
