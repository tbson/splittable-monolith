import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "#server/db/columns.ts";

// A customer's workspace. Every other row in the system belongs to one.
export const tenants = sqliteTable("tenants", {
    id: id(),
    name: text("name").notNull(),
    createdAt: createdAt()
});
