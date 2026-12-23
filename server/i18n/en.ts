import type { Messages } from "#server/utils/err-util.ts";

export const en: Messages = {
    invalid_input: "Something in this request is missing or invalid.",
    not_signed_in: "Please sign in to continue.",
    owner_only: "Only the owner of this workspace can do this.",
    not_found: "What you're looking for doesn't exist.",
    internal: "Something went wrong on our side. Please try again.",
    already_cancelled: "This subscription is already cancelled.",
    unpaid_invoice: "Pay the open invoice first, then cancel the subscription."
};
