import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { ErrUtil } from "#server/utils/err-util.ts";
import type { Input } from "./index.ts";

const schema: z.ZodType<Input, { id: string }> = z.object({
    id: z
        .string()
        .regex(/^[1-9]\d{0,14}$/)
        .transform(Number)
});

export const cancelSubscriptionVldt = zValidator("param", schema, (result, c) => {
    if (!result.success) return ErrUtil.json(c, { error: ErrUtil.INVALID_INPUT }, 400);
});
