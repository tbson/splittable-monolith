import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDb } from "#server/db/client.ts";
import { subscriptions } from "#server/modules/billing/schema/index.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedWorkspace } from "#server/test/seed.ts";
import { findSeatLimit, isSubscriptionActive } from "./index.ts";

// What other modules rely on when they ask Billing. Their callers check the workspace first, so no
// route test would notice if these functions stopped checking it.

const db = openDb(await startTestD1());
const acme = await seedWorkspace(db, "Acme", "owner@acme.test");
const globex = await seedWorkspace(db, "Globex", "owner@globex.test");
const now = new Date();

test("a workspace gets answers about its own subscription", async () => {
    expect(await findSeatLimit(db, globex.workspaceId, globex.subscriptionId)).toBe(5);
    expect(await isSubscriptionActive(db, globex.workspaceId, globex.subscriptionId, now)).toBe(true);
});

test("another workspace's subscription is unknown, and never active", async () => {
    expect(await findSeatLimit(db, acme.workspaceId, globex.subscriptionId)).toBeUndefined();
    expect(await isSubscriptionActive(db, acme.workspaceId, globex.subscriptionId, now)).toBe(false);
});

test("a subscription is active until the moment its period ends", async () => {
    const { workspaceId, subscriptionId } = acme;
    const row = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, subscriptionId))
        .get();
    const end = row!.endsAt;
    const justBefore = new Date(end.getTime() - 1);
    expect(await isSubscriptionActive(db, workspaceId, subscriptionId, justBefore)).toBe(true);
    expect(await isSubscriptionActive(db, workspaceId, subscriptionId, end)).toBe(false);
});
