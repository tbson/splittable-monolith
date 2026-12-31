import type { Context } from "hono";
import { present } from "./pres.ts";

// Nothing to load, decide or save: the session is only a cookie, so the answer does all the work.
export function signOutAction(c: Context) {
    return present(c);
}
