import { openDb } from "#server/db/client.ts";
import type { AppEvent, Env } from "#server/env.ts";
import { recordCancellationAnnounced } from "#server/modules/billing/api/index.ts";
import { sendWinback } from "#server/modules/marketing/api/index.ts";

// Who reacts to what. It lives here because the app is where modules meet: the module that
// announces an event never learns who listens.
async function handle(event: AppEvent, env: Env) {
    const db = openDb(env.DB);
    switch (event.type) {
        case "subscription.cancelled": {
            const { tenantId, subscriptionId } = event;
            await sendWinback(db, { tenantId, subscriptionId }, new Date());
            // Last, when every listener is done. Until then the sweep announces it again.
            await recordCancellationAnnounced(db, subscriptionId, new Date());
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
