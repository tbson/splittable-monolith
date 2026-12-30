import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";
import type { RoleName } from "#server/env.ts";
import { hashPassword } from "#server/modules/identity/internal/password.ts";

// Rows for the tests and for `bun run db:seed`. Nothing in the app uses this file.

const DAY = 24 * 60 * 60 * 1000;

export const PASSWORD = "demo-password";
const passwordHash = await hashPassword(PASSWORD);

export async function seedPerson(db: Db, email: string) {
    const user = await db.get<{ id: number }>(sql`
        INSERT INTO users (email) VALUES (${email}) RETURNING id
    `);
    await db.run(sql`
        INSERT INTO password_credentials (user_id, password_hash) VALUES (${user.id}, ${passwordHash})
    `);
    return user;
}

export async function seedMember(db: Db, workspaceId: number, email: string, role: RoleName) {
    const user = await seedPerson(db, email);
    const { id } = await db.get<{ id: number }>(sql`
        INSERT INTO workspaces_users (workspace_id, user_id, role, is_primary)
        VALUES (${workspaceId}, ${user.id}, ${role}, 1)
        RETURNING id
    `);
    return { id, workspaceId, userId: user.id };
}

export async function seedTemplate(db: Db) {
    const subject = "Your subscription has ended";
    const body = "We're sorry to see you go. You are welcome back any time.";
    await db.run(sql`
        INSERT INTO email_templates (key, subject, body) VALUES ('winback', ${subject}, ${body})
        ON CONFLICT (key) DO NOTHING
    `);
}

// A workspace with an owner, and a subscription 10 days into a period of 30 days that cost 30.00.
export async function seedWorkspace(db: Db, name: string, ownerEmail: string) {
    await seedTemplate(db);
    const workspace = await db.get<{ id: number }>(sql`
        INSERT INTO workspaces (name) VALUES (${name}) RETURNING id
    `);
    const owner = await seedMember(db, workspace.id, ownerEmail, "OWNER");
    const plan = await db.get<{ id: number }>(sql`
        INSERT INTO plans (name, price_cents, seat_limit) VALUES ('Small', 3000, 5)
        ON CONFLICT (name) DO UPDATE SET price_cents = 3000
        RETURNING id
    `);
    const now = Date.now();
    const subscription = await db.get<{ id: number }>(sql`
        INSERT INTO subscriptions (workspace_id, plan_id, status, starts_at, ends_at, paid_cents)
        VALUES (${workspace.id}, ${plan.id}, 'active', ${now - 10 * DAY}, ${now + 20 * DAY}, 3000)
        RETURNING id
    `);
    return { workspaceId: workspace.id, owner, subscriptionId: subscription.id };
}
