import type { Db } from "#server/db/client.ts";
import type { RoleName } from "#server/env.ts";
import { plans, subscriptions } from "#server/modules/billing/schema/index.ts";
import { hashPassword } from "#server/modules/identity/internal/password.ts";
import {
    passwordCredentials,
    users,
    workspaces,
    workspacesUsers
} from "#server/modules/identity/schema/index.ts";
import { campaigns } from "#server/modules/marketing/schema/index.ts";

// Rows for the tests and for `bun run db:seed`. Nothing in the app uses this file.

const DAY = 24 * 60 * 60 * 1000;

export const PASSWORD = "demo-password";
const passwordHash = await hashPassword(PASSWORD);

export async function seedPerson(db: Db, email: string) {
    const user = await db.insert(users).values({ email }).returning().get();
    await db.insert(passwordCredentials).values({ userId: user.id, passwordHash });
    return user;
}

export async function seedMember(db: Db, workspaceId: number, email: string, role: RoleName) {
    const user = await seedPerson(db, email);
    return db
        .insert(workspacesUsers)
        .values({ workspaceId, userId: user.id, role, isPrimary: true })
        .returning()
        .get();
}

export async function seedCampaign(db: Db) {
    await db
        .insert(campaigns)
        .values({
            key: "winback",
            subject: "Your subscription has ended",
            body: "We're sorry to see you go. You are welcome back any time."
        })
        .onConflictDoNothing({ target: campaigns.key });
}

// A workspace with an owner, and a subscription 10 days into a period of 30 days that cost 30.00.
export async function seedWorkspace(db: Db, name: string, ownerEmail: string) {
    await seedCampaign(db);
    const workspace = await db.insert(workspaces).values({ name }).returning().get();
    const owner = await seedMember(db, workspace.id, ownerEmail, "OWNER");
    const plan = await db
        .insert(plans)
        .values({ name: "Small", priceCents: 3000, seatLimit: 5 })
        .onConflictDoUpdate({ target: plans.name, set: { priceCents: 3000 } })
        .returning()
        .get();
    const now = Date.now();
    const subscription = await db
        .insert(subscriptions)
        .values({
            workspaceId: workspace.id,
            planId: plan.id,
            status: "active",
            startsAt: new Date(now - 10 * DAY),
            endsAt: new Date(now + 20 * DAY),
            paidCents: 3000
        })
        .returning()
        .get();
    return { workspaceId: workspace.id, owner, subscriptionId: subscription.id };
}
