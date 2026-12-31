import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { findSubscriptions } from "#server/modules/billing/internal/subscription-repo.ts";
import { present } from "./pres.ts";

export type Result = { subscriptions: Awaited<ReturnType<typeof findSubscriptions>> };

export async function listSubscriptionsAction(c: Context<AppEnv>) {
    const { workspaceId } = c.get("member")!; // signedIn()
    return present(c, { subscriptions: await findSubscriptions(openDb(c.env.DB), workspaceId) });
}
