import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findSubscriptions } from "#server/modules/billing/internal/subscription-repo.ts";

export async function listSubscriptionsHandler(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    return c.json({ subscriptions: await findSubscriptions(openDb(c.env.DB), workspaceId) }, 200);
}
