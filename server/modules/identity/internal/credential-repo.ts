import { sql } from "drizzle-orm";
import type { Db } from "#server/db/client.ts";

export async function findCredentialByEmail(db: Db, email: string) {
    return db.get<{ id: number; userId: number; passwordHash: string } | undefined>(sql`
        SELECT c.id, c.user_id AS userId, c.password_hash AS passwordHash
        FROM password_credentials c
        JOIN users u ON u.id = c.user_id
        WHERE u.email = ${email}
    `);
}
