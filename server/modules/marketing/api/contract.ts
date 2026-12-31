import type { MarketingCopy } from "#server/modules/marketing/internal/copy-repo.ts";
import type { MarketingEmail } from "#server/modules/marketing/internal/email-repo.ts";
import type { Input, Result } from "#server/modules/marketing/api/action/send-winback/index.ts";

export type { MarketingCopy };

// What others may ask Marketing. Only plain data goes in and out, so the answer can come from this
// process or from another Worker, and the caller can't tell.
export type Marketing = {
    sendWinback(input: Input): Promise<Result>;
    listEmails(workspaceId: number): Promise<MarketingEmail[]>;
    // Only while Marketing moves.
    exportCopy(): Promise<MarketingCopy>;
    importCopy(copy: MarketingCopy): Promise<void>;
};
