import { join } from "node:path/posix";
import { expect, test } from "vitest";
import {
    type Files,
    importsOf,
    type Place,
    placeOf,
    readFolder,
    targetOf,
    withoutComments
} from "#server/test/imports.ts";

// The architecture, as rules that can fail. CLAUDE.md explains them; this file enforces them.
//
//   schema/        tables. May import any module's schema/, to declare a foreign key.
//   shared-logic/  pure logic that several cores of the module share.
//   internal/      the only place that queries, in SQL that names only the module's own tables.
//   usecase/       one folder per use case: a shell and its core. Knows no request, table or drizzle.
//   api/           the module's door: the only folder that others may import. index.ts is for other
//                  modules, router.ts says which request starts which action, and action/ holds what
//                  every entry point starts: a request, a message, the schedule or a command.
//                  A folder there without an index.ts is a flow (flows.test.ts).
//
// Beside the modules, external/<service>/ holds every call to a system that we don't own. It knows
// no module and no database, and index.ts is its door.

const LAYERS = ["schema", "shared-logic", "internal", "usecase", "api"];

// Who may depend on whom, by a call or a foreign key. A new dependency is an edit here, which
// somebody reviews. Without the list, it is an import that nobody notices.
const DEPENDS_ON: Record<string, string[]> = {
    billing: ["identity"],
    identity: [],
    marketing: [], // so it can run on a database of its own
    membership: ["billing", "identity"]
};

// Which modules may use which external service.
const EXTERNAL_USERS: Record<string, string[]> = {
    email: ["marketing"],
    payment: ["billing"]
};

function readServer(): Files {
    return readFolder(import.meta.dirname);
}

// Commands that a person types. They live outside the app, but keep its boundaries: only a module's
// api/, and no table. seed.ts makes up demo data, like server/test/, so it may look behind the doors.
function readScripts(): Files {
    const files = readFolder(join(import.meta.dirname, "../scripts"));
    files.delete("seed.ts");
    return new Map([...files].map(([path, source]) => [`scripts/${path}`, source]));
}

function mayImport(from: Place | null, to: Place) {
    if (to.layer === "api") return true;
    if (from?.layer === "schema" && to.layer === "schema") return true;
    if (from?.module !== to.module) return false;
    if (to.layer === "schema") return from.layer === "internal";
    if (to.layer === "usecase") return from.layer === "api" || (from.layer === "usecase" && from.unit === to.unit);
    return true;
}

function serviceOf(path: string | null) {
    const [top, service] = path?.split("/") ?? [];
    return top === "external" && service ? service : null;
}

function mayUseService(from: Place | null, service: string, target: string) {
    if (target !== `external/${service}/index.ts`) return false;
    if (!from || !["internal", "usecase", "api"].includes(from.layer)) return false;
    return EXTERNAL_USERS[service]?.includes(from.module) ?? false;
}

function mustBePure(path: string) {
    const place = placeOf(path);
    if (place?.layer === "shared-logic") return true;
    return place?.layer === "usecase" && /^modules\/\w+\/usecase\/[\w-]+\/core(\.ts$|\/)/.test(path);
}

const camelCase = (folder: string) =>
    folder.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

// The functions that take Hono's Context, so they see the request.
function takingTheRequest(code: string) {
    return [...code.matchAll(/(?:function (\w+)|const (\w+) = (?:async )?)(?:<[^>]*>)?\(([^)]*)\)/g)]
        .filter((m) => /\bContext\b/.test(m[3]!))
        .map((m) => m[1] ?? m[2]!);
}

// modules/<module>/usecase/<name>/ is a shell and a core. Without a core there is nothing to decide,
// so it is an action.
function usecaseViolations(files: Files): string[] {
    const found: string[] = [];
    for (const [path, source] of files) {
        const place = placeOf(path);
        if (place?.layer !== "usecase" || path.endsWith(".test.ts")) continue;
        const folder = `modules/${place.module}/usecase/${place.unit}/`;
        const file = path.slice(folder.length);
        if (!/^(index|core|core\/decide-[a-z-]+)\.ts$/.test(file)) {
            found.push(`${path}: a use case is index.ts and its core`);
        }
        if (file === "index.ts" && ![...files.keys()].some((other) => other.startsWith(`${folder}core`))) {
            found.push(`${path}: no core, so it is an action`);
        }
        for (const { spec } of importsOf(source)) {
            if (/^(hono|zod|@hono\/.*)(\/|$)/.test(spec) || spec.includes("/api/action/")) {
                found.push(`${path}: a use case knows no request (${spec})`);
            }
        }
    }
    return found;
}

// modules/<module>/api/action/<name>/ is what an entry point starts: <name>Action in index.ts, with
// pres.ts when a request starts it, and vldt.ts when that request has input. A request can start
// nothing else: router.ts holds every route, and answers none itself.
function actionViolations(files: Files): string[] {
    const found: string[] = [];
    for (const [path, source] of files) {
        if (path.endsWith(".test.ts") || path.startsWith("test/")) continue;
        const code = withoutComments(source);
        const startsActions = path.startsWith("scripts/") || path === "entry/cron.ts" || path === "entry/queue.ts";
        const folder = actionFolderOf(path);
        if (folder) {
            const name = folder.split("/").at(-1)!;
            if (path === `${folder}/index.ts`) {
                const main = `${camelCase(name)}Action`;
                if (!new RegExp(`^export .*\\b${main}\\b`, "m").test(code)) found.push(`${path}: no ${main}`);
                const seeing = takingTheRequest(code);
                for (const other of seeing.filter((seen) => seen !== main)) {
                    found.push(`${path}: ${other} sees the request, only ${main} may`);
                }
                if (seeing.length > 0 && !files.has(`${folder}/pres.ts`)) found.push(`${path}: no pres.ts`);
                if (code.includes("c.req.valid(") && !files.has(`${folder}/vldt.ts`)) found.push(`${path}: no vldt.ts`);
            }
            if (wordsInSql(code).length > 0) found.push(`${path}: an action with a query`);
        }
        const place = placeOf(path);
        if (place?.layer === "api" && place.unit !== "router.ts" && /\bnew Hono\b/.test(code)) {
            found.push(`${path}: routes belong in router.ts`);
        }
        if (place?.layer === "api" && place.unit === "router.ts" && /=>|\bfunction\b/.test(code)) {
            found.push(`${path}: answers a request itself, start an action`);
        }
        for (const { spec, typeOnly } of importsOf(source)) {
            if (folder && spec.startsWith("drizzle-orm")) found.push(`${path}: an action imports ${spec}`);
            const target = targetOf(path, spec);
            const to = placeOf(target);
            if (!to) continue;
            const action = actionFolderOf(target!);
            const from = placeOf(path);
            const ownDoor = from?.module === to.module && from.layer === "api" && !folder;
            if (action && action !== folder && !startsActions && !ownDoor) {
                found.push(`${path}: imports the action ${spec}`);
            }
            if (startsActions && !action && !typeOnly) found.push(`${path}: imports ${spec}, start an action`);
        }
    }
    return found;
}

// api/action/<name>/, or api/action/<flow>/<name>/. flows.test.ts checks the flows.
function actionFolderOf(path: string) {
    return /^(modules\/\w+\/api\/action\/.+)\/[^/]+$/.exec(path)?.[1];
}

// The plain name belongs to the use case or the action: with deleteTeam and deleteTeamAction, the
// query is deleteTeamRow.
function queriesNamedLikeActions(files: Files): string[] {
    const taken = new Set(
        [...files.keys()]
            .map((path) => actionFolderOf(path) ?? /^modules\/\w+\/usecase\/[\w-]+/.exec(path)?.[0])
            .filter((folder) => folder !== undefined)
            .map((folder) => camelCase(folder.split("/").at(-1)!))
    );
    return [...files]
        .filter(([path]) => placeOf(path)?.layer === "internal" && !path.endsWith(".test.ts"))
        .flatMap(([path, source]) =>
            [...source.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)]
                .filter((m) => taken.has(m[1]!))
                .map((m) => `${path}: ${m[1]}`)
        );
}

// Which module owns each table, read from the schema folders.
function tableOwners(files: Files) {
    const owners = new Map<string, string>();
    for (const [path, source] of files) {
        const place = placeOf(path);
        if (place?.layer !== "schema") continue;
        for (const m of source.matchAll(/\bsqliteTable\(\s*"(\w+)"/g)) owners.set(m[1]!, place.module);
    }
    return owners;
}

// Every word inside sql`...`, without the ${values}. A query names its tables in plain text, so no
// import shows that it reads another module's table.
function wordsInSql(code: string) {
    return [...code.matchAll(/\bsql(?:<[^`]*>)?`([^`]*)`/g)].flatMap(
        (m) => m[1]!.replace(/\$\{[^}]*\}/g, " ").match(/\w+/g) ?? []
    );
}

function violations(files: Files): string[] {
    const found: string[] = [];
    const owners = tableOwners(files);
    for (const [path, source] of files) {
        const code = withoutComments(source);
        const from = placeOf(path);
        const ownService = serviceOf(path);

        // How an import is written, tests included.
        for (const { spec } of importsOf(source)) {
            if (spec.startsWith("../")) found.push(`${path}: ${spec} climbs, use #server/`);
            else if (spec.startsWith("./") && spec.slice(2).includes("/")) {
                found.push(`${path}: ${spec} enters a subfolder, use #server/`);
            }
        }
        // Tests may look behind the doors.
        if (path.endsWith(".test.ts") || path.startsWith("test/")) continue;

        if (/\bjson\(\s*\{\s*error\b/.test(code)) {
            found.push(`${path}: error response by hand, use ErrUtil.json`);
        }
        if (from && !LAYERS.includes(from.layer)) {
            found.push(`${path}: not in ${LAYERS.join(", ")}`);
        }
        for (const word of new Set(wordsInSql(code))) {
            const owner = owners.get(word);
            if (owner && owner !== from?.module) found.push(`${path}: ${word} is a table of ${owner}`);
        }
        if (!ownService && /\bfetch\(/.test(code)) {
            found.push(`${path}: calls to other systems go through external/`);
        }
        for (const { spec } of importsOf(source)) {
            if (from?.layer === "usecase" && spec.startsWith("drizzle-orm")) {
                found.push(`${path}: a use case doesn't query (${spec})`);
            }
            const target = targetOf(path, spec);
            if (ownService) {
                const isKnown = target?.startsWith(`external/${ownService}/`) || target?.startsWith("utils/");
                if ((target && !isKnown) || spec.startsWith("drizzle-orm")) {
                    found.push(`${path}: an external service knows nothing of ours (${spec})`);
                }
                continue;
            }
            const service = serviceOf(target);
            if (service && !mayUseService(from, service, target!)) found.push(`${path}: may not import ${spec}`);
            const to = placeOf(target);
            if (to && !mayImport(from, to)) found.push(`${path}: may not import ${spec}`);
            if (to && path.startsWith("utils/")) found.push(`${path}: utils know no module (${spec})`);
        }
        if (mustBePure(path)) {
            for (const m of code.matchAll(
                /\b(async|await|Promise|fetch\(|Date\.now|new Date\(\)|Math\.random|crypto\.)/g
            )) {
                found.push(`${path}: must be pure, but uses ${m[1]}`);
            }
            for (const { spec, typeOnly } of importsOf(source)) {
                const target = targetOf(path, spec);
                const sharedLogic = `modules/${from!.module}/shared-logic/`;
                const pure = target?.startsWith("utils/") || target?.startsWith(sharedLogic);
                if (!typeOnly && !pure) found.push(`${path}: must be pure, but imports ${spec}`);
            }
        }
    }
    return found;
}

// The modules that each module imports, foreign keys included.
function dependenciesOf(files: Files) {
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
    return uses;
}

function dependencyList(files: Files): Record<string, string[]> {
    return Object.fromEntries([...dependenciesOf(files)].map(([module, uses]) => [module, [...uses].sort()]));
}

// Modules that can reach themselves through their imports. A cycle means that none of them can be
// understood, tested or extracted alone.
function modulesInCycles(files: Files): string[] {
    const uses = dependenciesOf(files);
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

test("a command keeps the module boundaries too", () => {
    const files = readScripts();
    expect([...files.keys()]).toContain("scripts/first-workspace.ts");
    expect(violations(files)).toEqual([]);
});

test("every entry point starts an action", () => {
    const files = new Map([...readServer(), ...readScripts()]);
    files.delete("scripts/module-graph.ts"); // a tool for developers: it reads the code, not the data
    // The one exception: Marketing may run in another Worker, so the event brings the owners' addresses
    // along. That is a question to Identity, not work that starts.
    expect(actionViolations(files)).toEqual([
        "entry/queue.ts: imports #server/modules/identity/api/index.ts, start an action"
    ]);
});

test("a use case is a shell and a core, and knows no request", () => {
    expect(usecaseViolations(readServer())).toEqual([]);
});

test("a query never takes the name of an action or a use case", () => {
    expect(queriesNamedLikeActions(readServer())).toEqual([]);
    const files = new Map([
        ["modules/a/usecase/delete-team/index.ts", ""],
        ["modules/a/api/action/list-teams/index.ts", ""],
        ["modules/a/internal/x.ts", "export const deleteTeam = 1;\nexport const listTeams = 2;\nexport const deleteTeamRow = 3;"]
    ]);
    expect(queriesNamedLikeActions(files)).toEqual([
        "modules/a/internal/x.ts: deleteTeam",
        "modules/a/internal/x.ts: listTeams"
    ]);
});

test("modules depend on what the list says, no more and no less", () => {
    expect(dependencyList(readServer())).toEqual(DEPENDS_ON);
});

test("no module depends on itself through others", () => {
    expect(modulesInCycles(readServer())).toEqual([]);
});

// ErrUtil writes an error's message in the browser. A util knows no module (above).
const SHARED_WITH_WEB = "#server/utils/err-util.ts";

test("the web client takes only types from the server, and the messages of its errors", () => {
    const files = readFolder(join(import.meta.dirname, "../web/src"));
    expect(files.size).toBeGreaterThan(3);
    const taken = [...files].flatMap(([path, source]) =>
        importsOf(source)
            .filter(({ spec, typeOnly }) => spec.startsWith("#server/") && !typeOnly)
            .filter(({ spec }) => spec !== SHARED_WITH_WEB)
            .map(({ spec }) => `${path}: ${spec}`)
    );
    expect(taken).toEqual([]);
});

// A rule that can't fail is only a comment. Each one is broken here on purpose.
const REFUSED: [name: string, path: string, source: string][] = [
    ["another module's internals", "modules/a/api/index.ts", 'import { x } from "#server/modules/b/internal/x.ts";'],
    ["a side-effect import", "modules/a/api/index.ts", 'import "#server/modules/b/internal/x.ts";'],
    ["a dynamic import", "modules/a/api/index.ts", 'const x = await import("#server/modules/b/internal/x.ts");'],
    ["an entry point behind a door", "entry/http.ts", 'import { x } from "#server/modules/a/internal/x.ts";'],
    ["a command behind a door", "scripts/x.ts", 'import { x } from "#server/modules/a/internal/x.ts";'],
    ["a use case that reads a table", "modules/a/usecase/x/index.ts", 'import { t } from "#server/modules/a/schema/index.ts";'],
    ["a use case that calls another", "modules/a/usecase/x/index.ts", 'import { y } from "#server/modules/a/usecase/y/index.ts";'],
    ["an error response by hand", "modules/a/api/action/x/pres.ts", "export const p = (c) => c.json({ error: SENTENCE }, 409);"],
    ["a use case that queries", "modules/a/usecase/x/index.ts", 'import { sql } from "drizzle-orm";'],
    ["a core that waits", "modules/a/usecase/x/core.ts", "export async function decide() {}"],
    ["a core that reads the clock", "modules/a/usecase/x/core.ts", "export const now = Date.now();"],
    ["shared logic with a package", "modules/a/shared-logic/x.ts", 'import { Hono } from "hono";'],
    ["a util that knows a module", "utils/x-util.ts", 'import { x } from "#server/modules/a/api/index.ts";'],
    ["an external service that knows a module", "external/email/x.ts", 'import { x } from "#server/modules/a/api/index.ts";'],
    ["an external service that queries", "external/email/x.ts", 'import { sql } from "drizzle-orm";'],
    ["an external service past its door", "modules/marketing/usecase/x/index.ts", 'import { x } from "#server/external/email/console.ts";'],
    ["a module that isn't on the service's list", "modules/a/usecase/x/index.ts", 'import { x } from "#server/external/email/index.ts";'],
    ["an entry point that calls a service", "entry/http.ts", 'import { x } from "#server/external/email/index.ts";'],
    ["a call to another system", "modules/a/internal/x.ts", 'const answer = await fetch("https://example.test");'],
    ["an unknown folder", "modules/a/services/x.ts", ""],
    ["an import that climbs", "modules/a/api/x.test.ts", 'import { x } from "../internal/x.ts";']
];
test.each(REFUSED)("refused: %s", (_name, path, source) => {
    expect(violations(new Map([[path, source]]))).toHaveLength(1);
});

test("refused: an action that queries, hides the request or is started from the wrong place", () => {
    const own = "#server/modules/a/api/action/list-xs/index.ts";
    const files = new Map([
        ["modules/a/api/action/list-xs/index.ts", "export async function listXsAction(c: Context) { c.req.valid(1); }"],
        ["modules/a/api/action/steps/index.ts", "export function stepsAction(c: Context<A>) {}\nasync function step(c: Context<A>) {}"],
        ["modules/a/api/action/steps/pres.ts", ""],
        ["modules/a/api/action/query/index.ts", "export const queryAction = () => sql`DELETE FROM xs`;"],
        ["modules/a/api/action/nameless/index.ts", "export function somethingElse() {}"],
        ["modules/a/api/router.ts", `import { x } from "${own}";`],
        ["modules/a/internal/x.ts", `import { x } from "${own}";`],
        ["modules/b/api/index.ts", `import { x } from "${own}";`],
        ["entry/cron.ts", `import { x } from "${own}";`],
        ["entry/queue.ts", 'import { x } from "#server/modules/a/api/index.ts";'],
        ["modules/a/api/action/clean-up/sweep/index.ts", "export function wipe() {}"],
        ["modules/b/api/router.ts", 'new Hono().get("/", pub(), async (c) => c.text("hello"));'],
        ["modules/b/api/hidden.ts", 'new Hono().get("/hidden", hiddenAction);']
    ]);
    expect(actionViolations(files)).toEqual([
        "modules/a/api/action/list-xs/index.ts: no pres.ts",
        "modules/a/api/action/list-xs/index.ts: no vldt.ts",
        "modules/a/api/action/steps/index.ts: step sees the request, only stepsAction may",
        "modules/a/api/action/query/index.ts: an action with a query",
        "modules/a/api/action/nameless/index.ts: no namelessAction",
        `modules/a/internal/x.ts: imports the action ${own}`,
        `modules/b/api/index.ts: imports the action ${own}`,
        "entry/queue.ts: imports #server/modules/a/api/index.ts, start an action",
        "modules/a/api/action/clean-up/sweep/index.ts: no sweepAction",
        "modules/b/api/router.ts: answers a request itself, start an action",
        "modules/b/api/hidden.ts: routes belong in router.ts"
    ]);
});

test("refused: a use case without a core, or one that knows the request", () => {
    const files = new Map([
        ["modules/a/usecase/x/index.ts", 'import type { Context } from "hono";'],
        ["modules/a/usecase/y/index.ts", ""],
        ["modules/a/usecase/y/core.ts", ""],
        ["modules/a/usecase/y/pres.ts", ""]
    ]);
    expect(usecaseViolations(files)).toEqual([
        "modules/a/usecase/x/index.ts: no core, so it is an action",
        "modules/a/usecase/x/index.ts: a use case knows no request (hono)",
        "modules/a/usecase/y/pres.ts: a use case is index.ts and its core"
    ]);
});

test("refused: another module's table in a query", () => {
    const join = "db.all(sql`SELECT x.id FROM xs x JOIN ys y ON y.id = x.y_id WHERE x.id = ${id}`)";
    const files = new Map([
        ["modules/a/schema/index.ts", 'export const xs = sqliteTable("xs", {});'],
        ["modules/b/schema/index.ts", 'export const ys = sqliteTable("ys", {});'],
        ["modules/a/internal/x-repo.ts", join]
    ]);
    expect(violations(files)).toEqual(["modules/a/internal/x-repo.ts: ys is a table of b"]);
});

const ALLOWED: [name: string, path: string, source: string][] = [
    ["another module's api", "modules/a/usecase/x/index.ts", 'import { x } from "#server/modules/b/api/index.ts";'],
    ["a foreign key across modules", "modules/a/schema/index.ts", 'import { t } from "#server/modules/b/schema/index.ts";'],
    ["a core with a type from outside", "modules/a/usecase/x/core.ts", 'import type { Db } from "#server/db/client.ts";'],
    ["a service, from a module on its list", "modules/marketing/usecase/x/index.ts", 'import { x } from "#server/external/email/index.ts";'],
    ["a call to another system, in its adapter", "external/email/x.ts", 'const answer = await fetch("https://example.test");'],
    ["a comment about a Promise", "modules/a/usecase/x/core.ts", "// No Promise in here."]
];
test.each(ALLOWED)("allowed: %s", (_name, path, source) => {
    expect(violations(new Map([[path, source]]))).toEqual([]);
});

test("a dependency is found, by a call or by a foreign key", () => {
    const files = new Map([
        ["modules/a/usecase/x/index.ts", 'import { x } from "#server/modules/c/api/index.ts";'],
        ["modules/a/schema/index.ts", 'import { t } from "#server/modules/b/schema/index.ts";'],
        ["modules/b/schema/index.ts", ""]
    ]);
    expect(dependencyList(files)).toEqual({ a: ["b", "c"], b: [] });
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
