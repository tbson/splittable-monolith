import { app } from "#server/app/app.ts";
import type { Env } from "./env.ts";

// The Worker's entry points. They connect, and decide nothing.
export default { fetch: app.fetch } satisfies ExportedHandler<Env>;
