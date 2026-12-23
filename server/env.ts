export type Env = {
    DB: D1Database;
    SESSION_SECRET: string; // signs the session cookie
};

export type RoleName = "OWNER" | "USER";

// The signed-in person, in the workspace they are working in. The guard sets it.
export type Member = { id: number; tenantId: number; role: RoleName };

// `member` is missing on a route marked pub().
export type AppEnv = { Bindings: Env; Variables: { member?: Member } };
