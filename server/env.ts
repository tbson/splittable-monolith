export type Env = { DB: D1Database };

// The signed-in person, in the workspace they are working in.
export type Member = { id: number; tenantId: number; role: "OWNER" | "USER" };

// `member` is missing when nobody is signed in.
export type AppEnv = { Bindings: Env; Variables: { member?: Member } };
