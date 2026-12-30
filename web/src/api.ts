import { DetailedError, hc } from "hono/client";
import type { AppType } from "#server/entry/http.ts"; // only the type: no server code gets here
import type { WebHeaders } from "#server/utils/client-util.ts";

// Tells the server that a browser is asking, so signing in answers with a cookie.
const headers: WebHeaders = { "x-client": "web" };

// Typed by the server's routes. Rename a field there, and this folder stops compiling.
export const api = hc<AppType>("/", { headers }).api;

// The body of an error response, when there was a response.
function bodyOf(error: unknown): { error?: string; message?: string } | undefined {
    if (error instanceof DetailedError) return error.detail?.data ?? undefined;
    return undefined;
}

// The code is for the program.
export function codeOf(error: unknown) {
    return bodyOf(error)?.error;
}

// The message is for the person, and the server has already written it.
export function messageOf(error: unknown) {
    return bodyOf(error)?.message ?? "Can't reach the server. Please try again.";
}
