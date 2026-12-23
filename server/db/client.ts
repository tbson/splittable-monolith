import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";

// Use cases carry this handle and pass it to internal/. Only internal/ queries with it.
export type Db = DrizzleD1Database;

export function openDb(d1: D1Database): Db {
    return drizzle(d1);
}
