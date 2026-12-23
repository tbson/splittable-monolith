# The Splittable Monolith

Companion code for the book *The Splittable Monolith*: a modular monolith with a functional core and an imperative shell, on Cloudflare Workers and D1.

The product is a team workspace sold by subscription. It is small on purpose: it holds what the book explains, and nothing else.

## Run it

You need [Bun](https://bun.sh) and Node 22 or newer. No Cloudflare account.

```sh
bun install
bun run db:migrate   # creates the local database
bun run test
bun run dev
```

There is no sign-in yet, so in the running app every route except `/api/health` answers 401. The tests show the use case at work.

## Where to look

| To see | Open |
|---|---|
| A decision with no database in it | `server/modules/billing/usecase/cancel-subscription/logic.ts` |
| The shell that carries it out | `server/modules/billing/usecase/cancel-subscription/index.ts` |
| A rule that only the database can hold | `recordCancellation` in `server/modules/billing/internal/subscription-repo.ts` |
| The same request sent ten times at once | `server/modules/billing/api/router.test.ts` |
| The architecture as a test that can fail | `server/boundaries.test.ts` |
| Every business rule, and where it is enforced | `docs/business-rules.md` |
| The instructions an AI agent gets | `CLAUDE.md` |

## Licence

The code is under the MIT licence. The text of the book is not part of this repository or its licence.
