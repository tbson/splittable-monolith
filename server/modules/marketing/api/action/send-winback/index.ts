import type { Db } from "#server/db/client.ts";
import { sendEmail } from "#server/external/email/index.ts";
import { findOwnerEmails } from "#server/modules/identity/api/index.ts";
import {
    findTemplate,
    insertEmailOnce,
    recordSent
} from "#server/modules/marketing/internal/email-repo.ts";

export type Input = { workspaceId: number; subscriptionId: number };
export type Result = "sent" | "already_sent" | "no_recipient";

// What a test may replace: the call to a system that we don't own. Everyone else leaves it out.
const deps = { sendEmail };

// Started by an event, which may arrive more than once, so it must be safe to repeat.
export async function sendWinbackAction(
    db: Db,
    { workspaceId, subscriptionId }: Input,
    now: Date,
    { sendEmail } = deps
): Promise<Result> {
    const to = await findOwnerEmails(db, workspaceId);
    if (to.length === 0) return "no_recipient";

    // Not a failure the business knows about: the app was set up without its data. The event is
    // tried again, so nothing is lost while somebody adds it.
    const template = await findTemplate(db, "winback");
    if (!template) throw new Error('There is no "winback" row in email_templates');

    const email = await insertEmailOnce(db, { templateId: template.id, workspaceId, subscriptionId });
    if (email.sentAt) return "already_sent";

    // If we stop between these two lines, the next try sends the email again, with the same key.
    // The other order could lose it.
    await sendEmail({
        key: `marketing-email-${email.id}`,
        to,
        subject: template.subject,
        text: template.body
    });
    await recordSent(db, email.id, now);
    return "sent";
}
