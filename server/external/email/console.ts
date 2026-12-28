import type { Email } from "./interfaces.ts";

// The demo writes the email to the log, so nobody needs an account with an email service. The
// adapter of a real one is a file beside this one, named after the company.
export async function sendEmail(email: Email) {
    console.log("email", JSON.stringify(email));
}
