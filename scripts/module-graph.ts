// Draws which module depends on which, as a Mermaid graph (GitHub and most editors show it).
// Usage: bun run graph
// It reads imports, so an event isn't in it: server/entry/queue.ts says who listens to whom.
import { join } from "node:path/posix";
import { type Files, importsOf, placeOf, readFolder, targetOf } from "#server/test/imports.ts";

export function moduleGraph(files: Files) {
    const arrows = new Map<string, Set<string>>(); // "a b" → why a depends on b
    for (const [path, source] of files) {
        const from = placeOf(path);
        if (!from || path.endsWith(".test.ts")) continue;
        for (const { spec } of importsOf(source)) {
            const to = placeOf(targetOf(path, spec));
            if (!to || to.module === from.module) continue;
            const arrow = `${from.module} ${to.module}`;
            const reasons = arrows.get(arrow) ?? new Set();
            arrows.set(arrow, reasons.add(to.layer === "schema" ? "foreign key" : "call"));
        }
    }
    const lines = [...arrows].sort().map(([arrow, reasons]) => {
        const [from, to] = arrow.split(" ");
        return `    ${from} -->|${[...reasons].sort().join(" + ")}| ${to}`;
    });
    return ["flowchart LR", ...lines].join("\n");
}

if (import.meta.main) {
    console.log(moduleGraph(readFolder(join(import.meta.dirname, "../server"))));
}
