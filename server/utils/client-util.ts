import type { Context } from "hono";

// What our web page sends with every request. The page imports this type, so the two sides can't
// drift apart: change it here, and the page stops compiling.
export type WebHeaders = { "x-client": "web" };

const HEADER = "x-client" satisfies keyof WebHeaders;
const WEB = "web" satisfies WebHeaders[typeof HEADER];

export class ClientUtil {
    // Our web page, or something else: a mobile app, a script, an AI agent.
    static isWebClient(c: Context): boolean {
        return c.req.header(HEADER) === WEB;
    }
}
