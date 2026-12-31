import type { Db } from "#server/db/client.ts";
import { isSubscriptionActive } from "#server/modules/billing/api/index.ts";
import { findUserIdByEmail } from "#server/modules/identity/api/index.ts";
import { findTeam, insertMember, isMember } from "#server/modules/membership/internal/team-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { decide } from "./core.ts";

export type Params = { id: number };
export type Body = { email: string };
export type Result =
    | { ok: true }
    | ErrOf<
          "not_found" | "not_in_workspace" | "subscription_lapsed" | "already_member" | "team_full"
      >;

export async function addMember(
    db: Db,
    workspaceId: number,
    { id, email }: Params & Body,
    now: Date
): Promise<Result> {
    const team = await findTeam(db, workspaceId, id);
    if (!team) return { error: "not_found" };
    const userId = await findUserIdByEmail(db, workspaceId, email);
    if (userId === undefined) return { error: "not_in_workspace" };

    // Billing answers as of now. If the subscription ends before the write below, this person
    // still gets in: the business accepts that, so the two modules can stay apart.
    const { subscriptionId } = team;
    const subscriptionActive = await isSubscriptionActive(db, workspaceId, subscriptionId, now);
    const alreadyMember = await isMember(db, team.id, userId);

    const decision = decide({ subscriptionActive, alreadyMember });

    switch (decision.kind) {
        case "refused":
            return { error: decision.error };
        case "add": {
            const outcome = await insertMember(db, team.id, userId, now);
            switch (outcome.kind) {
                case "added":
                    return { ok: true };
                case "alreadyMember":
                    return { error: "already_member" };
                case "teamFull":
                    return { error: "team_full", params: { limit: outcome.limit } };
            }
        }
    }
}
