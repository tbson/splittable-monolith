import { expect, test } from "vitest";
import { moduleGraph } from "./module-graph.ts";

test("one arrow per pair of modules, with every reason on it", () => {
    const files = new Map([
        ["modules/a/schema/index.ts", 'import { t } from "#server/modules/b/schema/index.ts";'],
        ["modules/a/usecase/x/index.ts", 'import { x } from "#server/modules/b/api/index.ts";'],
        ["modules/a/api/index.ts", 'import { x } from "#server/modules/a/usecase/x/index.ts";'],
        ["modules/b/api/x.test.ts", 'import { a } from "#server/modules/a/api/index.ts";'],
        ["entry/http.ts", 'import { a } from "#server/modules/a/api/index.ts";']
    ]);
    expect(moduleGraph(files)).toBe("flowchart LR\n    a -->|call + foreign key| b");
});
