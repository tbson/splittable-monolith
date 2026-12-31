# Business rules

Every policy and rule of the business, and where the code enforces it.

- **Policy**: What the business wants, too general to code. It lives only here.
- **Rule**: A policy made precise enough to check.
- **Must be true**: *At every commit* (stored data never breaks it), *When acting* (checked when someone does something), *When computed*, or *Eventually* (a little late is fine).
- **Status**: Empty when the rule is enforced as written. Otherwise it says what is missing.
- Not here: Input formats, retries and other system rules. The wait after five wrong passwords is a system rule too, but it is listed, because its numbers are a choice for the owner.
- Change a rule's row and its code in the same commit. A rule without a policy is a question for the owner.

Paths are inside `server/modules/`.

## Nobody leaves owing money

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| No cancelled subscription has an unpaid invoice | At every commit | Billing | `cancelUnlessUnpaid` in `billing/internal/subscription-repo.ts` | Cancelling respects it. Creating an invoice must too, once it is built |

## People pay only for what they use

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| The refund is prorated by the time left, rounded down to a cent | When computed | Billing | `billing/usecase/cancel-subscription/core.ts` | |
| A subscription is cancelled once, and refunded at most once | At every commit | Billing | `cancelUnlessUnpaid`; the unique index `payments_refund_key` | |
| A refund is paid back through the payment service, once | Eventually | Billing | `billing/api/action/cancellation/pay-refunds/`, every 5 minutes; the same key on every try | The demo writes the refund to the log |

## Try to win customers back

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| A cancelled subscription brings a win-back email, right away | Eventually | Marketing, told by Billing | `marketing/api/action/send-winback/`, started by `server/entry/queue.ts`; `billing/api/action/announcement/announce-cancellations/` repeats what was missed | The demo writes the email to the log |
| It goes to the workspace's owners who aren't locked | When acting | The app asks Identity, and tells Marketing | `findOwnerEmails` in `identity/internal/member-repo.ts`, called in `server/entry/queue.ts` | |
| One win-back email per cancellation | At every commit for the record | Marketing | The unique index `marketing_emails_subscription_id_template_id_key` | The email itself can repeat after a crash, or when two copies of the event run at once. It then has the same key, for the email service to drop |
| Only an owner sees which emails the workspace got | When acting | The app | `owner()` on the route in `server/entry/marketing-emails.ts` | |
| People can refuse marketing emails | When acting | Marketing | None | Not built. A real product needs it before it sends the first one |

## The owner decides about money

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| Only an owner may cancel the subscription | When acting | Billing | `owner()` on the route in `billing/api/router.ts` | The page hides the button from everyone else, only as a courtesy |
| Anyone in the workspace may see its subscription | When acting | Billing | `signedIn()` on the route in `billing/api/router.ts` | |

## The small plan is for small teams

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| Nobody is added to a full team | At every commit | Membership | `insertMember` in `membership/internal/team-repo.ts` | |
| A team's limit is its plan's number of seats | Eventually | Billing owns the number, Membership keeps a copy | `membership/usecase/create-team/` | Copied when the team starts. Following a change of plan isn't built |
| A person is in a team once | At every commit | Membership | The unique index `members_team_id_user_id_key`, and `insertMember` | |

## Only paying teams grow

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| A team starts, and a member is added, only while the subscription is active | When acting | Membership asks Billing | `refusalToGrow` in `membership/shared-logic/growth.ts`, used by `create-team` and `add-member` | Someone added in the same moment as a cancellation is accepted, so the two modules can stay apart |
| Active means not cancelled, and inside the paid period | When computed | Billing | `isSubscriptionActive` in `billing/internal/subscription-repo.ts` | |
| A subscription pays for one team | At every commit | Membership | The unique index on `teams.subscription_id` | |

## A team belongs to a workspace

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| Only people of the workspace can join its teams | When acting | Membership asks Identity | `membership/usecase/add-member/index.ts` | Invitations aren't built |
| Any member of the workspace may create a team, and see the teams and who is in them; only an owner adds people | When acting | Membership | The markers in `membership/api/router.ts` | |

## Only the right people get in

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| A route is closed until it says who may call it | When acting | Identity | `identity/api/guard.ts` | |
| Nobody reaches another workspace's data | When acting | All | The workspace comes from the session; every query on an id from outside takes `workspaceId` | |
| An unknown email answers like a wrong password | When acting | Identity | `identity/usecase/sign-in/core.ts` | |
| A person with no workspace answers like a wrong password | When acting | Identity | `identity/usecase/sign-in/core.ts` | |
| "Locked" is told only to someone with the right password | When acting | Identity | `identity/usecase/sign-in/core.ts` | |
| Five wrong passwords in a row for one email from one IP address, then a wait of 15 minutes for that pair, with or without an account | At every commit | Identity | `recordFailureInAdvance` in `identity/internal/sign-in-failure-repo.ts`; numbers in `identity/usecase/sign-in/index.ts` | After the wait, one more wrong password starts a new one. Guessing one email through many addresses isn't limited |
| After 24 hours without a wrong password, the count starts again from zero | Eventually | Identity | `identity/api/action/forget-wrong-passwords/`, every 5 minutes | |
| A locked or removed person is out at once | When acting | Identity | `identity/api/guard.ts` reads the person on every request | |
| A browser gets its session in a cookie that page scripts can't read; any other client gets the token itself | When acting | Identity | `identity/api/action/sign-in/pres.ts` | |
| A request with a cookie must come from our own pages | When acting | Identity | `identity/api/guard.ts` | A token in the `Authorization` header needs no such check: no browser adds it by itself |
| A workspace has one or more owners, all with the same rights | When acting | Identity | Several: nothing limits them in `workspaces_users`. At least one: not enforced | Nothing can remove, lock or demote a person yet. The first feature that can must keep one owner who isn't locked |
| A person has at most one primary workspace, the one that signing in opens | At every commit | Identity | The unique index `workspaces_users_primary_key` | |
