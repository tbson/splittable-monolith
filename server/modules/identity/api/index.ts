import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { signInHandler } from "#server/modules/identity/usecase/sign-in/index.ts";
import { signInVldt } from "#server/modules/identity/usecase/sign-in/vldt.ts";
import { signOutHandler } from "#server/modules/identity/usecase/sign-out/index.ts";
import { whoAmIHandler } from "#server/modules/identity/usecase/who-am-i/index.ts";
import { pub, signedIn } from "./access.ts";

export { owner, pub, signedIn } from "./access.ts";
export { guard } from "./guard.ts";
export {
    firstWorkspaceStatements,
    newestWorkspaceId
} from "#server/modules/identity/internal/first-workspace.ts";
export {
    findEmails,
    findOwnerEmails,
    findUserIdByEmail
} from "#server/modules/identity/internal/member-repo.ts";
export {
    deleteQuietSignInFailures
} from "#server/modules/identity/internal/sign-in-failure-repo.ts";

export const identityRouter = new Hono<AppEnv>()
    .post("/sign-in", pub(), signInVldt, signInHandler)
    .post("/sign-out", pub(), signOutHandler)
    .get("/me", signedIn(), whoAmIHandler);
