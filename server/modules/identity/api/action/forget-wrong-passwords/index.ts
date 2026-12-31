import type { Db } from "#server/db/client.ts";
import { deleteSignInFailuresBefore } from "#server/modules/identity/internal/sign-in-failure-repo.ts";

const QUIET_MS = 24 * 60 * 60 * 1000;

// After 24 hours without a wrong password, the count starts again from zero. With or without an
// account: a difference here would say which emails have one.
export async function forgetWrongPasswordsAction(db: Db, now: Date) {
    await deleteSignInFailuresBefore(db, new Date(now.getTime() - QUIET_MS));
}
