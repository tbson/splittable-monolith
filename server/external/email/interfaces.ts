// What the product needs from an email service, in its own words.
export type EmailService = {
    // Throws when the service gives no answer: the email may have been sent, so try again with the
    // same key.
    sendEmail(email: Email): Promise<void>;
};

export type Email = {
    // The same key means the same email. Real email services take one, and drop a repeat.
    key: string;
    to: string[];
    subject: string;
    text: string;
};
