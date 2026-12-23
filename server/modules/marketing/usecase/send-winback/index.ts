import type { Db } from "#server/db/client.ts";
import { findOwnerEmails } from "#server/modules/identity/api/index.ts";
import { sendEmail } from "#server/modules/marketing/internal/email.ts";
import { insertWinbackOnce, recordSent } from "#server/modules/marketing/internal/send-repo.ts";

export type Input = { tenantId: number; subscriptionId: number };
export type Result = "sent" | "already_sent" | "no_recipient";

// Started by an event, which may arrive more than once, so it must be safe to repeat.
export async function sendWinback(
    db: Db,
    { tenantId, subscriptionId }: Input,
    now: Date
): Promise<Result> {
    const to = await findOwnerEmails(db, tenantId);
    if (to.length === 0) return "no_recipient";

    const send = await insertWinbackOnce(db, subscriptionId);
    if (send.sentAt) return "already_sent";

    // If we stop between these two lines, the next try sends the email again, with the same key.
    // The other order could lose it.
    await sendEmail({
        key: `campaign-send-${send.id}`,
        to,
        subject: "Your subscription has ended",
        text: "We're sorry to see you go. You are welcome back any time."
    });
    await recordSent(db, send.id, now);
    return "sent";
}
