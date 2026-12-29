import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";

// Everything that travels through the queue. Another module's event is added with `|`.
export type AppEvent = SubscriptionCancelled;

export type Env = {
    DB: D1Database;
    EVENTS: Queue<AppEvent>; // handled in server/entry/queue.ts
    SESSION_SECRET: string; // signs the session cookie
};

export type RoleName = "OWNER" | "USER";

// The signed-in person, in the workspace they are working in. The guard sets it.
export type Member = { id: number; workspaceId: number; role: RoleName };

// `member` is missing on a route marked pub().
export type AppEnv = { Bindings: Env; Variables: { member?: Member } };
