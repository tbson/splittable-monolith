# Flows

**A flow is all the actions that together satisfy one need, of a user or of the business.** It ends when the need is satisfied. To see how big one need is, ask after each action: if everything stopped here, would they have what they came for?

An action that satisfies its need alone isn't listed here: it is in the table of features in [product.md](product.md). In the code, a flow is a folder in a module's `api/action/`, when the module has two or more of its actions. This page also shows what a folder can't: the order, and the actions in other modules.

`server/flows.test.ts` fails when a flow folder or one of its actions is missing here, and when an action named here is gone. A new flow gets a section with the same parts.

## Cancel a subscription and get the refund

- **Whose need:** The customer's.
- **Ends when:** The refund is paid. Without a refund, when the subscription is cancelled.
- **Remembered in:** The refund's row in `payments`. It stays `pending` until the payment service has paid.
- **Who coordinates:** The server. The schedule comes back until nothing is pending.

| Step | Action | Started by |
|---|---|---|
| 1. Cancel, record the refund, announce the cancellation | `billing/api/action/cancellation/cancel-subscription` | `POST /api/subscriptions/:id/cancel` |
| 2. Pay the refund | `billing/api/action/cancellation/pay-refunds` | Every 5 minutes |

## Win the customer back

- **Whose need:** The business's. The customer never asked for this email, so it is a flow of its own, and Marketing can leave without the cancellation noticing.
- **Ends when:** The email is sent.
- **Remembered in:** The subscription's row, which says whether everybody has heard of the cancellation. Marketing remembers in `marketing_emails` which email it owes and whether it was sent.
- **Who coordinates:** The server. The queue starts the steps, and the schedule repeats an event that was lost.

| Step | Action | Started by |
|---|---|---|
| 1. Send the win-back email | `marketing/api/action/send-winback` | The event `subscription.cancelled` |
| 2. Stop announcing the cancellation | `billing/api/action/announcement/close-announcement` | The same event, when every listener is done |
| If step 2 never came: announce it again | `billing/api/action/announcement/announce-cancellations` | Every 5 minutes |

On this branch, step 1 runs in the app or in Marketing's own Worker (`marketing/`). `server/entry/queue.ts` asks for it through Marketing's contract, so the flow is the same in both places.

Billing's folder is called `announcement`, not `winback`, because Billing never learns who listens.
