import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscriptionHandler } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { cancelSubscriptionVldt } from "#server/modules/billing/usecase/cancel-subscription/vldt.ts";
import { owner } from "#server/modules/identity/api/index.ts";

// What other modules may ask Billing. Answers, not rows: nobody else works out what "active" means.
export {
    findSeatLimit,
    isSubscriptionActive
} from "#server/modules/billing/internal/subscription-repo.ts";

export const billingRouter = new Hono<AppEnv>().post(
    "/:id/cancel",
    owner(),
    cancelSubscriptionVldt,
    cancelSubscriptionHandler
);
