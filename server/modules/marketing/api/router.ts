import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner } from "#server/modules/identity/api/index.ts";
import { listEmailsHandler } from "#server/modules/marketing/usecase/list-emails/index.ts";

export const marketingRouter = new Hono<AppEnv>().get("/", owner(), listEmailsHandler);
