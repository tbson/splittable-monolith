# Business rules

Every policy and rule of the business, and where the code enforces it.

- **Policy**: What the business wants, too general to code. It lives only here.
- **Rule**: A policy made precise enough to check.
- **Must be true**: *At every commit* (stored data never breaks it), *When acting* (checked when someone does something), *When computed*, or *Eventually* (a little late is fine).
- **Status**: Empty when the rule is enforced as written. Otherwise it says what is missing.
- Not here: Input formats, retries and other system rules.
- Change a rule's row and its code in the same commit. A rule without a policy is a question for the owner.

Paths are inside `server/modules/`.

## Nobody leaves owing money

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| No cancelled subscription has an unpaid invoice | At every commit | Billing | `recordCancellation` in `billing/internal/subscription-repo.ts` | Cancelling respects it. Creating an invoice must too, once it is built |

## People pay only for what they use

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| The refund is prorated by the time left, rounded down to a cent | When computed | Billing | `billing/usecase/cancel-subscription/logic.ts` | |
| A subscription is cancelled once, and refunded at most once | At every commit | Billing | `recordCancellation`; the unique index `payments_refund_key` | |
| A refund is paid back through the payment provider | Eventually | Billing | None | It is recorded as `pending`. Paying it isn't built |

## The owner decides about money

| Rule | Must be true | Module | Enforced in | Status |
|---|---|---|---|---|
| Only an owner may cancel the subscription | When acting | Billing | `ownerOnly()` on the route in `billing/api/index.ts` | Sign-in isn't built, so nobody can call it yet |
