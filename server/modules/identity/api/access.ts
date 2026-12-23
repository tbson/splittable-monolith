import type { MiddlewareHandler } from "hono";

// Who may call a route. A marker does nothing by itself: it is a label that the guard reads, so
// a module's whole access policy can be read in its route table.
export type Access = "anyone" | "signedIn" | "owner";

function mark(access: Access) {
    const marker: MiddlewareHandler = (_c, next) => next();
    return Object.assign(marker, { access });
}

export const pub = () => mark("anyone");
export const signedIn = () => mark("signedIn");
export const owner = () => mark("owner");

type Route = { method: string; path: string; handler: unknown };

// What each endpoint says, and "unmarked" when it says nothing.
export function accessByEndpoint(routes: Route[]): Map<string, Access | "unmarked"> {
    const endpoints = new Map<string, Access | "unmarked">();
    for (const { method, path, handler } of routes) {
        const endpoint = `${method} ${path}`;
        const { access } = handler as { access?: Access };
        endpoints.set(endpoint, access ?? endpoints.get(endpoint) ?? "unmarked");
    }
    return endpoints;
}
