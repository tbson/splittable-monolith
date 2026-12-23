import type { Messages } from "#server/utils/err-util.ts";

export const en: Messages = {
    invalid_input: "Something in this request is missing or invalid.",
    not_signed_in: "Please sign in to continue.",
    other_site: "This request didn't come from our own pages, so it was blocked.",
    forbidden: "You don't have permission to do this.",
    not_found: "What you're looking for doesn't exist.",
    internal: "Something went wrong on our side. Please try again.",
    invalid_credentials: "The email or password is incorrect.",
    too_many_attempts: ({ minutes }) => {
        const unit = minutes === 1 ? "minute" : "minutes";
        return `Too many wrong passwords. Try again in ${minutes} ${unit}.`;
    },
    no_workspace: "Your account has no workspace yet.",
    locked: "Your access to this workspace is locked. Contact its owner.",
    already_cancelled: "This subscription is already cancelled.",
    unpaid_invoice: "Pay the open invoice first, then cancel the subscription."
};
