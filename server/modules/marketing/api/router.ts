import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner } from "#server/modules/identity/api/index.ts";
import { listEmailsAction } from "#server/modules/marketing/api/action/list-emails/index.ts";

export const marketingRouter = new Hono<AppEnv>().get("/", owner(), listEmailsAction);
