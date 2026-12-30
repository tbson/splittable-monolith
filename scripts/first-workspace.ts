// The SQL that gives a deployed app its first workspace, with one owner. There is no sign-up.
// Usage: see "Deploy it" in README.md. The SQL goes to stdout, and the new password to stderr.
import { z } from "zod";
import { hashPassword } from "#server/modules/identity/internal/password.ts";

const DAY = 24 * 60 * 60 * 1000;

export async function firstWorkspaceSql(emailInput: string, password: string, now: Date) {
    const email = quote(z.email().parse(emailInput.trim().toLowerCase()));
    const hash = quote(await hashPassword(password));
    const start = now.getTime();
    return [
        "insert into workspaces (name) values ('My workspace')",
        `insert into users (email) values (${email})`,
        `insert into password_credentials (user_id, password_hash)
            select id, ${hash} from users where email = ${email}`,
        `insert into workspaces_users (workspace_id, user_id, role, is_primary)
            select (select max(id) from workspaces), id, 'OWNER', 1 from users where email = ${email}`,
        `insert into plans (name, price_cents, seat_limit) values ('Small', 3000, 5)
            on conflict (name) do nothing`,
        `insert into subscriptions (workspace_id, plan_id, status, starts_at, ends_at, paid_cents)
            select (select max(id) from workspaces), id, 'active', ${start}, ${start + 30 * DAY}, 3000
            from plans where name = 'Small'`,
        `insert into email_templates (key, subject, body) values ('winback', 'Your subscription has ended',
            'We are sorry to see you go. You are welcome back any time.')
            on conflict (key) do nothing`
    ].join(";\n");
}

function quote(text: string) {
    return `'${text.replaceAll("'", "''")}'`;
}

if (import.meta.main) {
    const email = process.argv[2];
    if (!email) throw new Error("Usage: node scripts/first-workspace.ts <email>");
    const password = crypto.randomUUID();
    console.log(await firstWorkspaceSql(email, password, new Date()));
    console.error(`Password for ${email}: ${password}`);
}
