import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscriptionHandler } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { cancelSubscriptionVldt } from "#server/modules/billing/usecase/cancel-subscription/vldt.ts";
import { owner } from "#server/modules/identity/api/index.ts";

// What others may ask Billing. Answers, not rows: nobody else works out what "active" means.
export {
    findSeatLimit,
    isSubscriptionActive,
    recordCancellationAnnounced
} from "#server/modules/billing/internal/subscription-repo.ts";

export { announceCancellations } from "#server/modules/billing/usecase/announce-cancellations/index.ts";

export const billingRouter = new Hono<AppEnv>().post(
    "/:id/cancel",
    owner(),
    cancelSubscriptionVldt,
    cancelSubscriptionHandler
);
