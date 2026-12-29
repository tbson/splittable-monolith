import type { Refund } from "./interfaces.ts";

// The demo writes the refund to the log, so nobody needs an account with a payment service, and no
// money moves. The adapter of a real one is a file beside this one, named after the company.
export async function sendRefund(refund: Refund) {
    console.log("refund", JSON.stringify(refund));
    return `demo-${refund.key}`;
}
