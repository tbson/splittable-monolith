import { openDb } from "#server/db/client.ts";
import type { AppEvent, Env } from "#server/env.ts";
import { closeAnnouncementAction } from "#server/modules/billing/api/action/announcement/close-announcement/index.ts";
import { findOwnerEmails } from "#server/modules/identity/api/index.ts";
import { marketingFor } from "./marketing.ts";

// Who reacts to what. It lives here because modules meet in entry/: the module that
// announces an event never learns who listens.
async function handle(event: AppEvent, env: Env) {
    const db = openDb(env.DB);
    switch (event.type) {
        case "subscription.cancelled": {
            const { workspaceId, subscriptionId } = event;
            const to = await findOwnerEmails(db, workspaceId);
            await marketingFor(env, workspaceId).sendWinback({ workspaceId, subscriptionId, to });
            // Last, when every listener is done. Until then the sweep announces it again.
            await closeAnnouncementAction(db, subscriptionId, new Date());
            return;
        }
        default:
            // Sent by another version of the app. Trying again wouldn't help.
            console.error("unknown event", event);
    }
}

// Each message succeeds or is tried again on its own.
export async function handleEvents(batch: MessageBatch<AppEvent>, env: Env) {
    for (const message of batch.messages) {
        try {
            await handle(message.body, env);
            message.ack();
        } catch (error) {
            console.error("event failed", message.body, error);
            message.retry({ delaySeconds: 30 });
        }
    }
}
