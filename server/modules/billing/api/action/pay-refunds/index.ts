import type { Db } from "#server/db/client.ts";
import { sendRefund } from "#server/external/payment/index.ts";
import {
    findPendingRefunds,
    recordRefundPaid
} from "#server/modules/billing/internal/payment-repo.ts";

// ponytail: the oldest come first, so 100 that always fail would hide the rest. If that ever
// happens, move a failed one to the back of the line.
const MAX_REFUNDS = 100;

// Cancelling a subscription only records its refund, because the payment service isn't part of the
// transaction. This pays what is recorded, and is started by a schedule until nothing is left.
export async function payRefundsAction(db: Db) {
    for (const { id, amountCents } of await findPendingRefunds(db, MAX_REFUNDS)) {
        try {
            // If we stop between these two lines, the next run asks again, with the same key.
            // The other order could record a refund that was never paid.
            const providerRef = await sendRefund({ key: `refund-${id}`, amountCents });
            await recordRefundPaid(db, id, providerRef);
        } catch (error) {
            // It stays pending, for the next run. The others don't wait for it.
            console.error("refund failed", id, error);
        }
    }
}
