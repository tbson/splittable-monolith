import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { en } from "#server/i18n/en.ts";

// The code is the contract: clients branch on it, so it never changes. The message is for
// people, and may be reworded any day.
export class ErrUtil {
    static readonly INVALID_INPUT = "invalid_input";
    static readonly NOT_SIGNED_IN = "not_signed_in";
    static readonly OWNER_ONLY = "owner_only";
    static readonly NOT_FOUND = "not_found";
    static readonly INTERNAL = "internal";
    static readonly ALREADY_CANCELLED = "already_cancelled";
    static readonly UNPAID_INVOICE = "unpaid_invoice";

    // The one shape of an error response.
    static json<S extends ContentfulStatusCode>(c: Context, error: ErrCode, status: S) {
        return c.json({ error, message: en[error] }, status);
    }
}

export type ErrCode = Extract<(typeof ErrUtil)[keyof typeof ErrUtil], string>;

// What every language file provides. A new code doesn't compile until it has a message.
export type Messages = Record<ErrCode, string>;
