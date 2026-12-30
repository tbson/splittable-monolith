import { WorkerEntrypoint } from "cloudflare:workers";
import {
    type Marketing,
    type MarketingCopy,
    openMarketing
} from "#server/modules/marketing/api/index.ts";

// Marketing as a Worker of its own: the same module, on its own database. It has no address on the
// internet. Only the app calls it, through a binding.
export default class extends WorkerEntrypoint<{ DB: D1Database }> implements Marketing {
    private marketing = openMarketing(this.env.DB);

    sendWinback(input: Parameters<Marketing["sendWinback"]>[0]) {
        return this.marketing.sendWinback(input);
    }
    listEmails(workspaceId: number) {
        return this.marketing.listEmails(workspaceId);
    }
    exportCopy() {
        return this.marketing.exportCopy();
    }
    importCopy(copy: MarketingCopy) {
        return this.marketing.importCopy(copy);
    }
}
