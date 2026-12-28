import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner } from "#server/modules/identity/api/index.ts";
import { listSendsHandler } from "#server/modules/marketing/usecase/list-sends/index.ts";

// Started by an event: see server/entry/queue.ts.
export { sendWinback } from "#server/modules/marketing/usecase/send-winback/index.ts";

export const marketingRouter = new Hono<AppEnv>().get("/", owner(), listSendsHandler);
