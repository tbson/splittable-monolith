import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { type Files, readFolder } from "#server/test/imports.ts";

// A flow is all the actions that together satisfy one need. Inside a module you see it as a folder in
// api/action/, and docs/flows.md shows all of them, across modules. This test keeps the two in step.
// It can't tell whether the actions serve one need. A person must.

type Action = { module: string; flow: string | null; name: string; folder: string };

// modules/<module>/api/action/<name>/, or modules/<module>/api/action/<flow>/<name>/.
function actionsOf(files: Files): Action[] {
    const actions: Action[] = [];
    for (const path of files.keys()) {
        const m = /^modules\/((\w+)\/api\/action\/(?:([\w-]+)\/)?([\w-]+))\/index\.ts$/.exec(path);
        if (m) actions.push({ folder: m[1]!, module: m[2]!, flow: m[3] ?? null, name: m[4]! });
    }
    return actions;
}

// Every flow folder, with the actions in it.
function flowFoldersOf(files: Files) {
    const flows = new Map<string, Action[]>();
    for (const action of actionsOf(files)) {
        if (!action.flow) continue;
        const folder = `${action.module}/api/action/${action.flow}`;
        flows.set(folder, [...(flows.get(folder) ?? []), action]);
    }
    return flows;
}

function folderViolations(files: Files): string[] {
    const found: string[] = [];
    const actions = actionsOf(files);
    const flows = flowFoldersOf(files);
    const known = new Set(actions.map(({ folder }) => folder));
    for (const path of files.keys()) {
        const folder = /^modules\/(\w+\/api\/action(?:\/.+)?)\/[^/]+$/.exec(path)?.[1];
        if (!folder) continue;
        if (flows.has(folder)) found.push(`${path}: a flow holds only actions`);
        else if (!known.has(folder)) found.push(`${path}: not in the folder of an action`);
    }
    for (const [folder, members] of flows) {
        if (members.length < 2) found.push(`${folder}: one action is not a flow, move it up`);
    }
    const seen = new Set<string>();
    for (const { module, name, folder } of actions) {
        if (seen.has(`${module} ${name}`)) found.push(`${folder}: ${module} has another action with this name`);
        seen.add(`${module} ${name}`);
        if (flows.has(`${module}/api/action/${name}`)) found.push(`${folder}: a flow has this name too`);
    }
    return found;
}

// docs/flows.md: one "## " section for each flow, which names its actions by their folders.
function pageViolations(markdown: string, files: Files): string[] {
    const found: string[] = [];
    const known = new Set(actionsOf(files).map(({ folder }) => folder));
    const sections = markdown.split(/^## /m).slice(1).map((section) => ({
        title: section.split("\n")[0]!,
        named: new Set([...section.matchAll(/`(\w+\/api\/action\/[\w/-]+)`/g)].map((m) => m[1]!))
    }));
    for (const { title, named } of sections) {
        if (named.size < 2) found.push(`"${title}" names fewer than two actions`);
        for (const folder of named) if (!known.has(folder)) found.push(`"${title}" names ${folder}, which is gone`);
    }
    for (const [folder, members] of flowFoldersOf(files)) {
        const isOnPage = sections.some(({ named }) => members.every((action) => named.has(action.folder)));
        if (!isOnPage) found.push(`${folder}: no flow on the page has all of its actions`);
    }
    return found;
}

const files = readFolder(import.meta.dirname);

test("a folder in api/action/ is an action, or a flow of several", () => {
    expect(folderViolations(files)).toEqual([]);
});

test("docs/flows.md shows every flow that has a folder, and names only actions that exist", () => {
    const page = readFileSync(join(import.meta.dirname, "../docs/flows.md"), "utf8");
    expect(flowFoldersOf(files).size).toBeGreaterThan(0);
    expect(pageViolations(page, files)).toEqual([]);
});

// The checker itself, on a small project.
const filesAt = (...paths: string[]): Files => new Map(paths.map((path) => [`modules/a/api/action/${path}`, ""]));

const REFUSED: [name: string, files: Files, problem: string][] = [
    ["a file beside the actions", filesAt("util.ts"), "modules/a/api/action/util.ts: not in the folder of an action"],
    ["a flow with a file of its own", filesAt("f/x/index.ts", "f/y/index.ts", "f/util.ts"), "modules/a/api/action/f/util.ts: a flow holds only actions"],
    ["a flow of one", filesAt("f/x/index.ts"), "a/api/action/f: one action is not a flow, move it up"],
    ["a flow in a flow", filesAt("f/x/index.ts", "f/y/index.ts", "f/g/z/index.ts"), "modules/a/api/action/f/g/z/index.ts: not in the folder of an action"],
    ["two actions with one name", filesAt("f/x/index.ts", "f/y/index.ts", "x/index.ts"), "a/api/action/x: a has another action with this name"],
    ["a flow named like an action", filesAt("f/f/index.ts", "f/y/index.ts"), "a/api/action/f/f: a flow has this name too"]
];
test.each(REFUSED)("refused: %s", (_name, files, problem) => {
    expect(folderViolations(files)).toEqual([problem]);
});

test("refused: a page that forgets an action, or names one that is gone", () => {
    const files = filesAt("f/x/index.ts", "f/y/index.ts", "z/index.ts");
    const pageWith = (...names: string[]) => `# Flows\n\n## F\n\n${names.map((name) => `\`a/api/action/${name}\``).join("\n")}\n`;
    expect(pageViolations(pageWith("f/x", "f/y", "z"), files)).toEqual([]);
    expect(pageViolations(pageWith("f/x", "z"), files)).toEqual(["a/api/action/f: no flow on the page has all of its actions"]);
    expect(pageViolations(pageWith("f/x", "f/y", "gone"), files)).toEqual(['"F" names a/api/action/gone, which is gone']);
});
