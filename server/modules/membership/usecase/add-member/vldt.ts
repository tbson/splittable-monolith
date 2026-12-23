import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { ErrUtil } from "#server/utils/err-util.ts";
import { InputUtil } from "#server/utils/input-util.ts";
import type { Body, Params } from "./index.ts";

const params: z.ZodType<Params, { id: string }> = z.object({ id: InputUtil.pathId });
const body: z.ZodType<Body, Body> = z.object({ email: InputUtil.email });

export const addMemberParamsVldt = zValidator("param", params, (result, c) => {
    if (!result.success) return ErrUtil.json(c, { error: ErrUtil.INVALID_INPUT }, 400);
});

export const addMemberVldt = zValidator("json", body, (result, c) => {
    if (!result.success) return ErrUtil.json(c, { error: ErrUtil.INVALID_INPUT }, 400);
});
