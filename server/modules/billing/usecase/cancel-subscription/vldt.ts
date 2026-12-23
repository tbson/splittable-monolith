import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { ErrUtil } from "#server/utils/err-util.ts";
import { InputUtil } from "#server/utils/input-util.ts";
import type { Input } from "./index.ts";

const schema: z.ZodType<Input, { id: string }> = z.object({ id: InputUtil.pathId });

export const cancelSubscriptionVldt = zValidator("param", schema, (result, c) => {
    if (!result.success) return ErrUtil.json(c, { error: ErrUtil.INVALID_INPUT }, 400);
});
