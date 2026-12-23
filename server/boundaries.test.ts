import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path/posix";
import { expect, test } from "vitest";

// The architecture, as rules that can fail. CLAUDE.md explains them; this file enforces them.
//
//   schema/     tables. May import any module's schema/, to declare a foreign key.
//   core/       pure rules that several use cases of the module share.
//   internal/   the only place that queries.
//   usecase/    one folder per use case. Never imports another use case, a table or drizzle.
//   api/        the module's door: the only folder that others may import.

type Files = Map<string, string>; // path under server/ → source
type Import = { spec: string; typeOnly: boolean };
type Place = { module: string; layer: string; unit: string };

const LAYERS = ["schema", "core", "internal", "usecase", "api"];

function readServer(): Files {
    return readFolder(import.meta.dirname);
}

function readFolder(folder: string): Files {
    const files: Files = new Map();
    for (const path of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
        // This file holds broken imports on purpose.
        if (!/\.tsx?$/.test(path) || path === basename(import.meta.filename)) continue;
        files.set(path, readFileSync(join(folder, path), "utf8"));
    }
    return files;
}

function withoutComments(source: string) {
    return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

// Every form: `import x from "a"`, `export * from "a"`, `import "a"` and `import("a")`.
function importsOf(source: string): Import[] {
    const code = withoutComments(source);
    const found: Import[] = [];
    for (const m of code.matchAll(/\b(?:import|export)\s+(type\s)?[^"';]*?\bfrom\s*["']([^"']+)["']/g)) {
        found.push({ spec: m[2]!, typeOnly: m[1] !== undefined });
    }
    for (const m of code.matchAll(/\bimport\s*\(?\s*["']([^"']+)["']/g)) {
        found.push({ spec: m[1]!, typeOnly: false });
    }
    return found;
}

// The imported file's path under server/, or null for a package.
function targetOf(path: string, spec: string) {
    if (spec.startsWith("#server/")) return spec.slice("#server/".length);
    if (spec.startsWith(".")) return join(dirname(path), spec);
    return null;
}

function placeOf(path: string | null): Place | null {
    const [top, module, layer, unit] = path?.split("/") ?? [];
    if (top !== "modules" || !module || !layer) return null;
    return { module, layer, unit: unit ?? "" };
}

function mayImport(from: Place | null, to: Place) {
    if (to.layer === "api") return true;
    if (from?.layer === "schema" && to.layer === "schema") return true;
    if (from?.module !== to.module) return false;
    if (to.layer === "schema") return from.layer === "internal";
    if (to.layer === "usecase") return from.layer === "api" || (from.layer === "usecase" && from.unit === to.unit);
    return true;
}

function isCore(path: string) {
    const place = placeOf(path);
    return place?.layer === "core" || (place?.layer === "usecase" && basename(path) === "logic.ts");
}

function violations(files: Files): string[] {
    const found: string[] = [];
    for (const [path, source] of files) {
        const code = withoutComments(source);
        const from = placeOf(path);

        // How an import is written, tests included.
        for (const { spec } of importsOf(source)) {
            if (spec.startsWith("../")) found.push(`${path}: ${spec} climbs, use #server/`);
            else if (spec.startsWith("./") && spec.slice(2).includes("/")) {
                found.push(`${path}: ${spec} enters a subfolder, use #server/`);
            }
        }
        // Tests may look behind the doors.
        if (path.endsWith(".test.ts") || path.startsWith("test/")) continue;

        for (const m of code.matchAll(/\berror:\s*["'`](\w+)["'`]\s*,\s*message/g)) {
            found.push(`${path}: error response "${m[1]}" by hand, use ErrUtil.json`);
        }
        if (from && !LAYERS.includes(from.layer)) {
            found.push(`${path}: not in ${LAYERS.join(", ")}`);
        }
        for (const { spec } of importsOf(source)) {
            if (from?.layer === "usecase" && spec.startsWith("drizzle-orm")) {
                found.push(`${path}: a use case doesn't query (${spec})`);
            }
            const target = targetOf(path, spec);
            const to = placeOf(target);
            if (to && !mayImport(from, to)) found.push(`${path}: may not import ${spec}`);
            if (to && path.startsWith("utils/")) found.push(`${path}: utils know no module (${spec})`);
        }
        if (isCore(path)) {
            for (const m of code.matchAll(
                /\b(async|await|Promise|fetch\(|Date\.now|new Date\(\)|Math\.random|crypto\.)/g
            )) {
                found.push(`${path}: the core is pure, but uses ${m[1]}`);
            }
            for (const { spec, typeOnly } of importsOf(source)) {
                const target = targetOf(path, spec);
                const pure = target?.startsWith("utils/") || target?.startsWith(`modules/${from!.module}/core/`);
                if (!typeOnly && !pure) found.push(`${path}: the core is pure, but imports ${spec}`);
            }
        }
    }
    return found;
}

// Modules that can reach themselves through their imports, foreign keys included. A cycle means that
// none of them can be understood, tested or extracted alone.
function modulesInCycles(files: Files): string[] {
    const uses = new Map<string, Set<string>>();
    for (const [path, source] of files) {
        const from = placeOf(path);
        if (!from || path.endsWith(".test.ts")) continue;
        const targets = uses.get(from.module) ?? new Set();
        uses.set(from.module, targets);
        for (const { spec } of importsOf(source)) {
            const to = placeOf(targetOf(path, spec));
            if (to && to.module !== from.module) targets.add(to.module);
        }
    }
    function reachableFrom(module: string) {
        const seen = new Set<string>();
        const queue = [...(uses.get(module) ?? [])];
        for (const next of queue) {
            if (seen.has(next)) continue;
            seen.add(next);
            queue.push(...(uses.get(next) ?? []));
        }
        return seen;
    }
    return [...uses.keys()].filter((module) => reachableFrom(module).has(module)).sort();
}

test("the code keeps the module boundaries", () => {
    const files = readServer();
    expect(files.size).toBeGreaterThan(10);
    expect(violations(files)).toEqual([]);
});

test("no module depends on itself through others", () => {
    expect(modulesInCycles(readServer())).toEqual([]);
});

test("the web client takes only types from the server", () => {
    const files = readFolder(join(import.meta.dirname, "../web/src"));
    expect(files.size).toBeGreaterThan(3);
    const taken = [...files].flatMap(([path, source]) =>
        importsOf(source)
            .filter(({ spec, typeOnly }) => spec.startsWith("#server/") && !typeOnly)
            .map(({ spec }) => `${path}: ${spec}`)
    );
    expect(taken).toEqual([]);
});

// A rule that can't fail is only a comment. Each one is broken here on purpose.
const REFUSED: [name: string, path: string, source: string][] = [
    ["another module's internals", "modules/a/api/index.ts", 'import { x } from "#server/modules/b/internal/x.ts";'],
    ["a side-effect import", "modules/a/api/index.ts", 'import "#server/modules/b/internal/x.ts";'],
    ["a dynamic import", "modules/a/api/index.ts", 'const x = await import("#server/modules/b/internal/x.ts");'],
    ["the app behind a door", "app/app.ts", 'import { x } from "#server/modules/a/internal/x.ts";'],
    ["a use case that reads a table", "modules/a/usecase/x/index.ts", 'import { t } from "#server/modules/a/schema/index.ts";'],
    ["a use case that calls another", "modules/a/usecase/x/index.ts", 'import { y } from "#server/modules/a/usecase/y/index.ts";'],
    ["a use case that queries", "modules/a/usecase/x/index.ts", 'import { eq } from "drizzle-orm";'],
    ["a core that waits", "modules/a/usecase/x/logic.ts", "export async function decide() {}"],
    ["a core that reads the clock", "modules/a/usecase/x/logic.ts", "export const now = Date.now();"],
    ["a core with a package", "modules/a/core/x.ts", 'import { Hono } from "hono";'],
    ["a util that knows a module", "utils/x-util.ts", 'import { x } from "#server/modules/a/api/index.ts";'],
    ["an unknown folder", "modules/a/services/x.ts", ""],
    ["an import that climbs", "modules/a/api/x.test.ts", 'import { x } from "../internal/x.ts";']
];
test.each(REFUSED)("refused: %s", (_name, path, source) => {
    expect(violations(new Map([[path, source]]))).toHaveLength(1);
});

const ALLOWED: [name: string, path: string, source: string][] = [
    ["another module's api", "modules/a/usecase/x/index.ts", 'import { x } from "#server/modules/b/api/index.ts";'],
    ["a foreign key across modules", "modules/a/schema/index.ts", 'import { t } from "#server/modules/b/schema/index.ts";'],
    ["a core with a type from outside", "modules/a/usecase/x/logic.ts", 'import type { Db } from "#server/db/client.ts";'],
    ["a comment about a Promise", "modules/a/usecase/x/logic.ts", "// No Promise in here."]
];
test.each(ALLOWED)("allowed: %s", (_name, path, source) => {
    expect(violations(new Map([[path, source]]))).toEqual([]);
});

test("a cycle is found, also through a third module", () => {
    const uses = (module: string) => `import { x } from "#server/modules/${module}/api/index.ts";`;
    const files = new Map([
        ["modules/a/api/index.ts", uses("b")],
        ["modules/b/api/index.ts", uses("c")],
        ["modules/c/api/index.ts", uses("a")],
        ["modules/d/api/index.ts", uses("a")]
    ]);
    expect(modulesInCycles(files)).toEqual(["a", "b", "c"]);
});
