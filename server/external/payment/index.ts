import * as adapter from "./console.ts";
import type { PaymentService } from "./interfaces.ts";

// The door: the only file that the rest of the server imports. To use another service, change the
// adapter's import.
export const { sendRefund }: PaymentService = adapter;
