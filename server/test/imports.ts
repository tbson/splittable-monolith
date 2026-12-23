import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path/posix";

// Reads which file imports which. The boundary test checks it, and `bun run graph` draws it.

export type Files = Map<string, string>; // path under server/ → source
export type Import = { spec: string; typeOnly: boolean };
export type Place = { module: string; layer: string; unit: string };

export function readFolder(folder: string): Files {
    const files: Files = new Map();
    for (const path of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
        // The boundary test holds broken imports on purpose.
        if (!/\.tsx?$/.test(path) || path === "boundaries.test.ts") continue;
        files.set(path, readFileSync(join(folder, path), "utf8"));
    }
    return files;
}

export function withoutComments(source: string) {
    return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

// Every form: `import x from "a"`, `export * from "a"`, `import "a"` and `import("a")`.
export function importsOf(source: string): Import[] {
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
export function targetOf(path: string, spec: string) {
    if (spec.startsWith("#server/")) return spec.slice("#server/".length);
    if (spec.startsWith(".")) return join(dirname(path), spec);
    return null;
}

export function placeOf(path: string | null): Place | null {
    const [top, module, layer, unit] = path?.split("/") ?? [];
    if (top !== "modules" || !module || !layer) return null;
    return { module, layer, unit: unit ?? "" };
}
