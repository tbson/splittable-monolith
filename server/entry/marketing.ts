import type { Env } from "#server/env.ts";
import { type Marketing, type MarketingCopy, openMarketing } from "#server/modules/marketing/api/index.ts";

// Only while Marketing moves: who acts for this workspace, the module here or the new Worker.
export function marketingFor(env: Env, workspaceId: number): Marketing {
    const moved = env.MARKETING_WORKSPACES.split(",");
    if (moved.includes("all") || moved.includes(String(workspaceId))) return env.MARKETING;
    return openMarketing(env.DB);
}

// Keeps both sides in step, so turning the flag works in both directions. It reports what it had to
// copy: once nobody writes, that must be nothing.
export async function syncMarketing(env: Env) {
    const here = openMarketing(env.DB);
    const [ours, theirs] = await Promise.all([here.exportCopy(), env.MARKETING.exportCopy()]);
    const toNew = missingFrom(theirs, ours);
    const toOld = missingFrom(ours, theirs);
    await env.MARKETING.importCopy(toNew);
    await here.importCopy(toOld);
    const copied = { toNew: toNew.sends.length, toOld: toOld.sends.length };
    console.log("marketing sync", JSON.stringify(copied));
    return copied;
}

// The rows of `source` that `target` lacks, or doesn't know to be sent.
function missingFrom(target: MarketingCopy, source: MarketingCopy): MarketingCopy {
    const nameOf = (send: MarketingCopy["sends"][number]) =>
        `${send.subscriptionId} ${send.campaignKey}`;
    const isSentByName = new Map(target.sends.map((send) => [nameOf(send), send.sentAt !== null]));
    const keys = new Set(target.campaigns.map(({ key }) => key));
    return {
        campaigns: source.campaigns.filter(({ key }) => !keys.has(key)),
        sends: source.sends.filter((send) => {
            const isSent = isSentByName.get(nameOf(send));
            return isSent === undefined || (!isSent && send.sentAt !== null);
        })
    };
}
