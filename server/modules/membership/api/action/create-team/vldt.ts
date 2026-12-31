import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { Input } from "#server/modules/membership/usecase/create-team/index.ts";
import { ErrUtil } from "#server/utils/err-util.ts";

const schema: z.ZodType<Input, Input> = z.object({
    name: z.string().trim().min(1).max(100),
    subscriptionId: z.number().int().positive()
});

export const createTeamVldt = zValidator("json", schema, (result, c) => {
    if (!result.success) return ErrUtil.json(c, { error: ErrUtil.INVALID_INPUT }, 400);
});
