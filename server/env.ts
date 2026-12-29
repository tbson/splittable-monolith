import type { SubscriptionCancelled } from "#server/modules/billing/api/events.ts";
import type { Marketing } from "#server/modules/marketing/api/index.ts";

// Everything that travels through the queue. Another module's event is added with `|`.
export type AppEvent = SubscriptionCancelled;

export type Env = {
    DB: D1Database;
    EVENTS: Queue<AppEvent>; // handled in server/entry/queue.ts
    SESSION_SECRET: string; // signs the session cookie
    MARKETING: Marketing; // the new Worker (marketing/index.ts)
    // The workspaces it acts for: "" for none, "1,5" for some, "all". Read in server/entry/marketing.ts.
    MARKETING_WORKSPACES: string;
};

export type RoleName = "OWNER" | "USER";

// The signed-in person, in the workspace they are working in. The guard sets it.
export type Member = { id: number; workspaceId: number; role: RoleName };

// `member` is missing on a route marked pub().
export type AppEnv = { Bindings: Env; Variables: { member?: Member } };
