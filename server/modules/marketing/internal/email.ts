type Email = {
    // The same key means the same email. Real email services take one, and drop a repeat.
    key: string;
    to: string[];
    subject: string;
    text: string;
};

// The demo writes the email to the log, so nobody needs an account with an email service.
// A real one is called here, and nothing else changes.
export async function sendEmail(email: Email) {
    console.log("email", JSON.stringify(email));
}
