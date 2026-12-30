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
    const copied = { toNew: toNew.emails.length, toOld: toOld.emails.length };
    console.log("marketing sync", JSON.stringify(copied));
    return copied;
}

// The rows of `source` that `target` lacks, or doesn't know to be sent.
function missingFrom(target: MarketingCopy, source: MarketingCopy): MarketingCopy {
    const nameOf = (email: MarketingCopy["emails"][number]) =>
        `${email.subscriptionId} ${email.templateKey}`;
    const isSentByName = new Map(target.emails.map((email) => [nameOf(email), email.sentAt !== null]));
    const keys = new Set(target.templates.map(({ key }) => key));
    return {
        templates: source.templates.filter(({ key }) => !keys.has(key)),
        emails: source.emails.filter((email) => {
            const isSent = isSentByName.get(nameOf(email));
            return isSent === undefined || (!isSent && email.sentAt !== null);
        })
    };
}
