import type { Db } from "#server/db/client.ts";
import { findSeatLimit, isSubscriptionActive } from "#server/modules/billing/api/index.ts";
import { insertTeam } from "#server/modules/membership/internal/team-repo.ts";
import type { ErrOf } from "#server/utils/err-util.ts";
import { decide } from "./core.ts";

export type Input = { name: string; subscriptionId: number };
export type Result =
    | { id: number }
    | ErrOf<"not_found" | "subscription_lapsed" | "subscription_in_use">;

export async function createTeam(
    db: Db,
    workspaceId: number,
    { name, subscriptionId }: Input,
    now: Date
): Promise<Result> {
    const seatLimit = await findSeatLimit(db, workspaceId, subscriptionId);
    if (seatLimit === undefined) return { error: "not_found" };
    const subscriptionActive = await isSubscriptionActive(db, workspaceId, subscriptionId, now);

    const decision = decide({ subscriptionActive, seatLimit });

    switch (decision.kind) {
        case "refused":
            return { error: decision.error };
        case "create": {
            const { memberLimit } = decision;
            const outcome = await insertTeam(db, { workspaceId, subscriptionId, name, memberLimit });
            if (outcome.kind === "subscriptionInUse") return { error: "subscription_in_use" };
            return { id: outcome.id };
        }
    }
}
