// What the product needs from a payment service, in its own words.
export type PaymentService = {
    // Returns the service's own id for the refund. Throws when the service gives no answer: the
    // money may have moved, so try again with the same key.
    sendRefund(refund: Refund): Promise<string>;
};

export type Refund = {
    // The same key means the same refund. Real payment services take one, and pay it once.
    key: string;
    amountCents: number;
};
