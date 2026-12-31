import { openDb } from "#server/db/client.ts";
import { exportCopy, importCopy } from "#server/modules/marketing/internal/copy-repo.ts";
import { findEmails } from "#server/modules/marketing/internal/email-repo.ts";
import { sendWinbackAction } from "#server/modules/marketing/api/action/send-winback/index.ts";
import type { Marketing } from "./contract.ts";

export type { Marketing, MarketingCopy } from "./contract.ts";

// Marketing on the database it is given: the app's, or its own.
export function openMarketing(d1: D1Database): Marketing {
    const db = openDb(d1);
    return {
        sendWinback: (input) => sendWinbackAction(db, input, new Date()),
        listEmails: (workspaceId) => findEmails(db, workspaceId),
        exportCopy: () => exportCopy(db),
        importCopy: (copy) => importCopy(db, copy)
    };
}
