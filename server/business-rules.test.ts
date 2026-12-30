import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { type Files, readFolder, withoutComments } from "#server/test/imports.ts";

// docs/business-rules.md says where each rule is enforced. This test keeps those places real: it
// fails when a file, a function or an index named there is gone. It can't tell whether the code
// carries out the rule correctly. The tests of the rule do that.

// The "Enforced in" cell of every rule.
function enforcedIn(markdown: string) {
    const cells: string[] = [];
    let column = -1;
    for (const line of markdown.split("\n")) {
        const row = line.split("|").map((cell) => cell.trim());
        if (row.length < 3) column = -1; // the table has ended
        else if (row.includes("Enforced in")) column = row.indexOf("Enforced in");
        else if (column >= 0 && !row[column]!.startsWith("---")) cells.push(row[column]!);
    }
    return cells;
}

function missingPlaces(cells: string[], files: Files) {
    const code = new Map(
        [...files]
            .filter(([path]) => !path.endsWith(".test.ts"))
            .map(([path, source]) => [path, withoutComments(source)] as const)
    );
    const pathsOf = (place: string) => {
        const path = place.startsWith("server/") ? place.slice("server/".length) : `modules/${place}`;
        return [...code.keys()].filter((file) => file === path || (path.endsWith("/") && file.startsWith(path)));
    };
    const holds = (paths: string[], name: string) => {
        const words = name.replace("()", "").split(".");
        const text = paths.map((path) => `${path}\n${code.get(path)}`).join("\n");
        return words.every((word) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(text));
    };

    const missing: string[] = [];
    for (const cell of cells) {
        for (const [, place] of cell.matchAll(/`([^`]+)`/g)) {
            const found = place!.includes("/") ? pathsOf(place!).length > 0 : holds([...code.keys()], place!);
            if (!found) missing.push(place!);
        }
        // "`name` in `file`": the name must be in that very file.
        for (const [, name, file] of cell.matchAll(/`([^`/]+)`[^`;]* in `([^`]+)`/g)) {
            const paths = pathsOf(file!);
            if (paths.length > 0 && !holds(paths, name!)) missing.push(`${name} in ${file}`);
        }
    }
    return missing;
}

test("every place named in docs/business-rules.md exists", () => {
    const cells = enforcedIn(readFileSync(join(import.meta.dirname, "../docs/business-rules.md"), "utf8"));
    expect(cells.length).toBeGreaterThan(20);
    expect(missingPlaces(cells, readFolder(import.meta.dirname))).toEqual([]);
});

// The checker itself, on a small project.
const FILES: Files = new Map([
    ["modules/a/internal/repo.ts", "// oldName\nexport function record() {}"],
    ["modules/a/schema/index.ts", 'unique("a_b_key")'],
    ["modules/a/usecase/x/index.ts", ""],
    ["modules/a/api/router.test.ts", "onlyInTests()"]
]);
const CELLS: [cell: string, missing: string[]][] = [
    ["`record` in `a/internal/repo.ts`; the unique index `a_b_key`", []],
    ["`a/usecase/x/`, started by hand", []],
    ["None", []],
    ["`record` in `a/schema/index.ts`", ["record in a/schema/index.ts"]],
    ["`a/internal/gone.ts`", ["a/internal/gone.ts"]],
    ["`rec`", ["rec"]],
    ["`oldName`", ["oldName"]],
    ["`onlyInTests()`", ["onlyInTests()"]]
];
test.each(CELLS)("the places in: %s", (cell, missing) => {
    const table = `| Rule | Enforced in | Status |\n|---|---|---|\n| Any | ${cell} | |\n`;
    expect(missingPlaces(enforcedIn(table), FILES)).toEqual(missing);
});
