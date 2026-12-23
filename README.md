# The Splittable Monolith

Companion code for the book *The Splittable Monolith*: a modular monolith with a functional core and an imperative shell, on Cloudflare Workers and D1.

The product is a team workspace sold by subscription. It is small on purpose: it holds what the book explains, and nothing else.

## Run it

You need [Bun](https://bun.sh) and Node 22 or newer. No Cloudflare account.

```sh
bun install
cp .dev.vars.example .dev.vars   # the local secret that signs sessions
bun run db:migrate               # creates the local database
bun run db:seed                  # two workspaces and three people
bun run test
bun run dev
```

There is no web page yet. Sign in and look around with `curl`, using the port that `bun run dev` prints:

```sh
URL=http://localhost:5173
curl -i $URL/api/identity/sign-in -H 'content-type: application/json' \
  -d '{"email":"owner@acme.test","password":"demo-password"}'

# Copy the value of the session cookie from the answer.
SESSION=...
curl $URL/api/identity/me -H "cookie: session=$SESSION"

# Acme's own subscription is 1. Subscription 2 is Globex's, and for Acme it doesn't exist.
curl -X POST $URL/api/subscriptions/2/cancel -H "cookie: session=$SESSION" -H "origin: $URL"
curl -X POST $URL/api/subscriptions/1/cancel -H "cookie: session=$SESSION" -H "origin: $URL"
```

## Where to look

| To see | Open |
|---|---|
| A decision with no database in it | `server/modules/billing/usecase/cancel-subscription/logic.ts` |
| The shell that carries it out | `server/modules/billing/usecase/cancel-subscription/index.ts` |
| A rule that only the database can hold | `recordCancellation` in `server/modules/billing/internal/subscription-repo.ts` |
| The same request sent ten times at once | `server/modules/billing/api/router.test.ts` |
| Sign-in: four rules, whose order is a rule too | `server/modules/identity/usecase/sign-in/logic.ts` |
| A lockout that parallel guesses can't pass | `recordFailure` in `server/modules/identity/internal/credential-repo.ts` |
| A route that forgot to say who may call it, refused | `server/modules/identity/api/guard.ts` |
| The architecture as a test that can fail | `server/boundaries.test.ts` |
| Every business rule, and where it is enforced | `docs/business-rules.md` |
| The instructions an AI agent gets | `CLAUDE.md` |

## Licence

The code is under the MIT licence. The text of the book is not part of this repository or its licence.
