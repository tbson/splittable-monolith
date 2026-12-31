import { DetailedError, hc } from "hono/client";
import type { AppType } from "#server/entry/http.ts"; // only the type: no server code gets here
import type { WebHeaders } from "#server/utils/client-util.ts";
import { ErrUtil, type WireErr } from "#server/utils/err-util.ts";

// Tells the server that a browser is asking, so signing in answers with a cookie.
const headers: WebHeaders = { "x-client": "web" };

// Typed by the server's routes. Rename a field there, and this folder stops compiling.
export const api = hc<AppType>("/", { headers }).api;

// The body of an error response, when there was a response.
function bodyOf(error: unknown): Partial<WireErr> | undefined {
    if (error instanceof DetailedError) return error.detail?.data ?? undefined;
    return undefined;
}

// The code is for the program.
export function codeOf(error: unknown) {
    return bodyOf(error)?.error;
}

// The message is for the person. The server sends the code and its params, never the words.
export function messageOf(error: unknown) {
    const { error: code, params } = bodyOf(error) ?? {};
    if (code === undefined) return "Can't reach the server. Please try again.";
    return ErrUtil.message({ error: code, params });
}
