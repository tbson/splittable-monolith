import type { SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";

// Use cases carry this handle and pass it to internal/. Only internal/ queries with it.
//
// Queries are plain SQL in Drizzle's sql`...`. Each ${value} in it is sent as a parameter, never
// pasted into the text, so nobody can inject SQL through a value.
export type Db = ReturnType<typeof openDb>;

export function openDb(d1: D1Database) {
    return drizzle(d1);
}

// Sends several statements as one transaction: all of them or none. Returns the rows of each.
// Drizzle's own db.batch crashes on D1 when a raw statement has parameters, so this asks D1.
export async function batch<const Statements extends SQL[]>(db: Db, statements: Statements) {
    const dialect = new SQLiteAsyncDialect();
    const prepared = statements.map((statement) => {
        const { sql, params } = dialect.sqlToQuery(statement);
        return db.$client.prepare(sql).bind(...params);
    });
    const results = await db.$client.batch(prepared);
    return results.map((result) => result.results) as { [K in keyof Statements]: unknown[] };
}
