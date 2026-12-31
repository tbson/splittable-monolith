# The product

A team workspace sold by subscription. A company gets a **workspace**, pays for a **subscription** to a plan, and puts its people into the **team** that the subscription pays for. When it cancels, it gets back the money for the unused days, and its owners get one email that invites them to come back: the win-back email.

It is small on purpose. It holds what the book *The Splittable Monolith* explains, and the list at the end says what is missing.

## Words

| Word | Meaning |
|---|---|
| Workspace | One customer's space. Every row belongs to one, and `workspaceId` says which |
| Workspace member | A person who can sign in to a workspace, as `OWNER` or `USER` (`workspaces_users`). In the Identity module and in `c.get("member")`, "member" means this |
| Team member | A person in a team (`members`). In the Membership module, "member" means this |
| Seat | A place for one person in a team. A plan says how many there are |

An owner decides about money and people: only an owner cancels the subscription, adds people to a team or sees the emails that were sent. Any workspace member may see the subscription, the teams and who is in them, and may create a team.

`bun run db:seed` creates two workspaces: Acme (`owner@acme.test`, `user@acme.test`) and Globex (`owner@globex.test`).

## Modules

| Module | Responsible for | Tables | Asks |
|---|---|---|---|
| Identity | Who a person is, where they belong, what they may do | `workspaces`, `users`, `workspaces_users`, `password_credentials`, `sign_in_failures` | Nobody |
| Billing | What a customer pays, owes and gets back | `plans`, `subscriptions`, `invoices`, `payments` | Identity: who is calling |
| Membership | Teams, the people in them, the limit on their number | `teams`, `members` | Identity: who is calling, is this person in the workspace. Billing: is the subscription active, how many seats |
| Marketing | The emails that try to win a customer back | `email_templates`, `marketing_emails` | Nobody. `server/entry/` asks Identity and passes the answer on, so Marketing can run as a Worker of its own (`marketing/`) |

Billing announces `subscription.cancelled` and doesn't know who listens. `server/entry/queue.ts` hands it to Marketing. `bun run graph` draws these dependencies from the code.

## Tables

An arrow is a foreign key, from the row that holds the id to the row that the id names. Red arrows cross from one module to another. Ids, dates and a few small columns are left out. The drawing shows `main`: on this branch, `marketing_emails` keeps the ids of the workspace and the subscription as plain numbers, without a foreign key.

![The 13 tables in four modules, with the foreign keys between them](erd.svg)

## Features

An action is what a request, an event or the schedule starts. It has a use case when there is something to decide, in `usecase/` of the same module and under the same name. Actions that together satisfy one need are a flow: [flows.md](flows.md) shows each flow from start to end.

| Feature | Started by | Action | Use case |
|---|---|---|---|
| Sign in, with a wait after five wrong passwords. A browser gets a cookie, any other client a token | `POST /api/identity/sign-in` | `identity/api/action/sign-in` | Yes |
| Sign out | `POST /api/identity/sign-out` | `identity/api/action/sign-out` |  |
| Who am I | `GET /api/identity/me` | `identity/api/action/who-am-i` |  |
| See the subscriptions | `GET /api/subscriptions` | `billing/api/action/list-subscriptions` |  |
| Cancel a subscription | `POST /api/subscriptions/:id/cancel` | `billing/api/action/cancellation/cancel-subscription` | Yes |
| Pay the refund | Every 5 minutes | `billing/api/action/cancellation/pay-refunds` |  |
| Announce again what was missed | Every 5 minutes | `billing/api/action/announcement/announce-cancellations` |  |
| Forget wrong passwords after 24 quiet hours | Every 5 minutes | `identity/api/action/forget-wrong-passwords` |  |
| Send the win-back email | The event `subscription.cancelled` | `marketing/api/action/send-winback` |  |
| Stop announcing a cancellation | The same event, when every listener is done | `billing/api/action/announcement/close-announcement` |  |
| See the emails that were sent | `GET /api/marketing-emails` | None in Marketing: `server/entry/marketing-emails.ts` asks through its contract |  |
| See the teams | `GET /api/teams` | `membership/api/action/list-teams` |  |
| Create a team | `POST /api/teams` | `membership/api/action/create-team` | Yes |
| See a team's members | `GET /api/teams/:id/members` | `membership/api/action/list-members` |  |
| Add a member | `POST /api/teams/:id/members` | `membership/api/action/add-member` | Yes |

`scripts/first-workspace.ts` starts three more: `identity/api/action/first-workspace`, `billing/api/action/first-subscription` and `marketing/api/action/winback-template`.

The payment service and the email service (`server/external/`) are demos: they write to the log. No money moves, and no email is sent.

Every rule, and where it is enforced: [business-rules.md](business-rules.md).

## Not built

The book discusses these, but they aren't in this repository:

- Signing up, and resetting a password.
- Buying a subscription, paying for a new team (`teams.status`), and changing a plan.
- Creating an invoice. The table and its rule exist.
- Inviting people by email (`invitations`).
- Setting up a workspace in several steps (`setups`).
- Trying a failed payment again for days, then locking the team (`dunning_runs`).
