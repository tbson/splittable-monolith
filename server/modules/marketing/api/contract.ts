import type { MarketingCopy } from "#server/modules/marketing/internal/copy-repo.ts";
import type { Send } from "#server/modules/marketing/internal/send-repo.ts";
import type { Input, Result } from "#server/modules/marketing/usecase/send-winback/index.ts";

export type { MarketingCopy };

// What others may ask Marketing. Only plain data goes in and out, so the answer can come from this
// process or from another Worker, and the caller can't tell.
export type Marketing = {
    sendWinback(input: Input): Promise<Result>;
    listSends(workspaceId: number): Promise<Send[]>;
    // Only while Marketing moves.
    exportCopy(): Promise<MarketingCopy>;
    importCopy(copy: MarketingCopy): Promise<void>;
};
