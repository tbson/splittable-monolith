import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { en } from "#server/i18n/en.ts";

// The code is the contract: clients branch on it, so it never changes. The message is for
// people, and may be reworded any day.
export class ErrUtil {
    static readonly INVALID_INPUT = "invalid_input";
    static readonly NOT_SIGNED_IN = "not_signed_in";
    static readonly OTHER_SITE = "other_site";
    static readonly FORBIDDEN = "forbidden";
    static readonly NOT_FOUND = "not_found";
    static readonly INTERNAL = "internal";
    static readonly INVALID_CREDENTIALS = "invalid_credentials";
    static readonly TOO_MANY_ATTEMPTS = "too_many_attempts";
    static readonly NO_WORKSPACE = "no_workspace";
    static readonly LOCKED = "locked";
    static readonly ALREADY_CANCELLED = "already_cancelled";
    static readonly UNPAID_INVOICE = "unpaid_invoice";
    static readonly SUBSCRIPTION_LAPSED = "subscription_lapsed";
    static readonly SUBSCRIPTION_IN_USE = "subscription_in_use";
    static readonly NOT_IN_WORKSPACE = "not_in_workspace";
    static readonly ALREADY_MEMBER = "already_member";
    static readonly TEAM_FULL = "team_full";

    // The one shape of an error response.
    static json<S extends ContentfulStatusCode>(c: Context, err: Err, status: S) {
        return c.json({ ...err, message: ErrUtil.message(err) }, status);
    }

    private static message(err: Err): string {
        const text = en[err.error];
        if (typeof text === "string") return text;
        // Messages ties each code to its params. TypeScript can't follow that through
        // en[err.error], so the call is cast.
        return (text as (params: object) => string)((err as { params: object }).params);
    }
}

export type ErrCode = Extract<(typeof ErrUtil)[keyof typeof ErrUtil], string>;

// The codes that carry data, for the message and for programs.
type ErrParams = {
    too_many_attempts: { minutes: number };
    team_full: { limit: number };
};

// An error as use cases return it. A code with params doesn't compile without them.
export type Err = {
    [C in ErrCode]: C extends keyof ErrParams
        ? { error: C; params: ErrParams[C] }
        : { error: C };
}[ErrCode];

// The errors of some codes only: ErrOf<"locked" | "no_workspace">.
export type ErrOf<C extends ErrCode> = Extract<Err, { error: C }>;

// What every language file provides. A new code doesn't compile until it has a message.
export type Messages = {
    [C in ErrCode]: C extends keyof ErrParams ? (params: ErrParams[C]) => string : string;
};
