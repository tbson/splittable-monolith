import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscriptionHandler } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { cancelSubscriptionVldt } from "#server/modules/billing/usecase/cancel-subscription/vldt.ts";
import { listSubscriptionsHandler } from "#server/modules/billing/usecase/list-subscriptions/index.ts";
import { owner, signedIn } from "#server/modules/identity/api/index.ts";

// What others may ask Billing. Answers, not rows: nobody else works out what "active" means.
export {
    findSeatLimit,
    firstSubscriptionStatements,
    isSubscriptionActive,
    recordCancellationAnnounced
} from "#server/modules/billing/internal/subscription-repo.ts";

export { announceCancellations } from "#server/modules/billing/usecase/announce-cancellations/index.ts";
export { payRefunds } from "#server/modules/billing/usecase/pay-refunds/index.ts";

export const billingRouter = new Hono<AppEnv>()
    .get("/", signedIn(), listSubscriptionsHandler)
    .post("/:id/cancel", owner(), cancelSubscriptionVldt, cancelSubscriptionHandler);
