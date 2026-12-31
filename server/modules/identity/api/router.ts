import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { signInAction } from "#server/modules/identity/api/action/sign-in/index.ts";
import { signInVldt } from "#server/modules/identity/api/action/sign-in/vldt.ts";
import { signOutAction } from "#server/modules/identity/api/action/sign-out/index.ts";
import { whoAmIAction } from "#server/modules/identity/api/action/who-am-i/index.ts";
import { pub, signedIn } from "./access.ts";

export const identityRouter = new Hono<AppEnv>()
    .post("/sign-in", pub(), signInVldt, signInAction)
    .post("/sign-out", pub(), signOutAction)
    .get("/me", signedIn(), whoAmIAction);
