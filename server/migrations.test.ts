import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

// SQLite can't change most things about a column, so the tool rebuilds the table: create __new_x,
// copy, DROP x, rename. The DROP also deletes the rows of every table that points at x with ON
// DELETE CASCADE, and D1 reports success: a migration runs in a transaction, where its PRAGMA
// foreign_keys=OFF does nothing. So a person looks at each DROP TABLE, and lists it here with the
// reason why no row is lost.
const REVIEWED_DROPS: Record<string, string> = {
    "0004_campaigns.sql: campaign_sends":
        "rebuild; no table references it, and a table with rows in it is refused, not emptied",
    "0007_marketing-without-foreign-keys.sql: marketing_emails":
        "rebuild; no table references it, and every column is copied"
};

const droppedTables = (sql: string) =>
    [...sql.matchAll(/\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?[`"[]?(\w+)/gi)].map(
        (match) => match[1]!
    );

test("migrations: every DROP TABLE has been reviewed", () => {
    const dir = new URL("./migrations/", import.meta.url);
    const drops = readdirSync(dir)
        .filter((file) => file.endsWith(".sql"))
        .flatMap((file) =>
            droppedTables(readFileSync(new URL(file, dir), "utf8")).map(
                (table) => `${file}: ${table}`
            )
        );
    expect(drops.sort()).toEqual(Object.keys(REVIEWED_DROPS).sort());
});

test("migrations: a DROP TABLE is found however it is written", () => {
    const sql = [
        "DROP TABLE `teams`;--> statement-breakpoint",
        'drop table if exists "members";',
        "DROP\n  TABLE users;",
        "DROP INDEX `x`;",
        "ALTER TABLE `a` DROP COLUMN `b`;"
    ].join("\n");
    expect(droppedTables(sql)).toEqual(["teams", "members", "users"]);
});
