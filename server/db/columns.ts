import { sql } from "drizzle-orm";
import { integer } from "drizzle-orm/sqlite-core";

// AUTOINCREMENT, so that a deleted row's id is never given to a new row.
export function id() {
    return integer("id").primaryKey({ autoIncrement: true });
}

export function createdAt() {
    return integer("created_at", { mode: "timestamp_ms" })
        .notNull()
        .default(sql`(unixepoch('subsec') * 1000)`);
}
