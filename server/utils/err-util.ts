import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { en } from "#server/i18n/en.ts";

// The code is the contract: clients branch on it, so it never changes. The message is for
// people, and may be reworded any day. The web client writes it, with message().
export class ErrUtil {
    static readonly INVALID_INPUT = "invalid_input";
    static readonly NOT_SIGNED_IN = "not_signed_in";
    static readonly OTHER_SITE = "other_site";
    static readonly FORBIDDEN = "forbidden";
    static readonly NOT_FOUND = "not_found";
    static readonly INTERNAL = "internal";
    static readonly INVALID_CREDENTIALS = "invalid_credentials";
    static readonly TOO_MANY_ATTEMPTS = "too_many_attempts";
    static readonly LOCKED = "locked";
    static readonly ALREADY_CANCELLED = "already_cancelled";
    static readonly UNPAID_INVOICE = "unpaid_invoice";
    static readonly SUBSCRIPTION_LAPSED = "subscription_lapsed";
    static readonly SUBSCRIPTION_IN_USE = "subscription_in_use";
    static readonly NOT_IN_WORKSPACE = "not_in_workspace";
    static readonly ALREADY_MEMBER = "already_member";
    static readonly TEAM_FULL = "team_full";

    // The one shape of an error response: the code and its params, never a message.
    static json<S extends ContentfulStatusCode>(c: Context, err: Err, status: S) {
        return c.json(err, status);
    }

    // Takes an error as it came over the wire. A page opened before a release may meet a code
    // it doesn't know, and then shows the general message.
    static message({ error, params }: WireErr): string {
        if (!Object.hasOwn(en, error)) return en.internal;
        const text = en[error as ErrCode];
        if (typeof text === "string") return text;
        if (!params) return en.internal;
        // Messages ties each code to its params. TypeScript can't follow that through
        // en[error], so the call is cast.
        return (text as (params: object) => string)(params);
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

// An error as a client receives it, before it knows the code.
export type WireErr = { error: string; params?: object };

// The errors of some codes only: ErrOf<"not_found" | "locked">.
export type ErrOf<C extends ErrCode> = Extract<Err, { error: C }>;

// What every language file provides. A new code doesn't compile until it has a message.
export type Messages = {
    [C in ErrCode]: C extends keyof ErrParams ? (params: ErrParams[C]) => string : string;
};
