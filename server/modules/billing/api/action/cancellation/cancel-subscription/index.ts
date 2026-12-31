import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { cancelSubscription, type Input } from "#server/modules/billing/usecase/cancel-subscription/index.ts";
import { present } from "./pres.ts";

export async function cancelSubscriptionAction(
    c: Context<AppEnv, string, { out: { param: Input } }>
) {
    const { workspaceId } = c.get("member")!; // owner()
    const input = c.req.valid("param");
    const result = await cancelSubscription(
        openDb(c.env.DB),
        c.env.EVENTS,
        workspaceId,
        input,
        new Date()
    );
    return present(c, result);
}
