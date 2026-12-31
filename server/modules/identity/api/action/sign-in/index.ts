import type { Context } from "hono";
import { openDb } from "#server/db/client.ts";
import type { AppEnv } from "#server/env.ts";
import { type Input, signIn } from "#server/modules/identity/usecase/sign-in/index.ts";
import { IpUtil } from "#server/utils/ip-util.ts";
import { present } from "./pres.ts";

export async function signInAction(c: Context<AppEnv, string, { out: { json: Input } }>) {
    const input = c.req.valid("json");
    const result = await signIn(
        openDb(c.env.DB),
        c.env.SESSION_SECRET,
        input,
        IpUtil.addressOf(c),
        new Date()
    );
    return present(c, result);
}
