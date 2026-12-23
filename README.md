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

# Start a team on Acme's subscription, add someone, and see who is in it.
curl $URL/api/teams -H "cookie: session=$SESSION" -H 'content-type: application/json' \
  -d '{"name":"Design","subscriptionId":1}'
curl $URL/api/teams/1/members -H "cookie: session=$SESSION" -H 'content-type: application/json' \
  -d '{"email":"user@acme.test"}'
curl $URL/api/teams/1/members -H "cookie: session=$SESSION"

# Cancel, then try to add someone else: a team only grows while it pays.
curl -X POST $URL/api/subscriptions/1/cancel -H "cookie: session=$SESSION" -H "origin: $URL"
curl $URL/api/teams/1/members -H "cookie: session=$SESSION" -H 'content-type: application/json' \
  -d '{"email":"owner@acme.test"}'
```

When the subscription is cancelled, the win-back email appears in the output of `bun run dev`. The demo sends no real email. A sweep runs every 5 minutes for events that were lost. To run it now:

```sh
curl -X POST "$URL/cdn-cgi/local/explorer/api/local/scheduled?worker=splittable-monolith" \
  -H 'content-type: application/json' -d '{"cron":"*/5 * * * *"}'
```

## Where to look

| To see | Open |
|---|---|
| A decision with no database in it | `server/modules/billing/usecase/cancel-subscription/logic.ts` |
| The shell that carries it out | `server/modules/billing/usecase/cancel-subscription/index.ts` |
| A rule that only the database can hold | `recordCancellation` in `server/modules/billing/internal/subscription-repo.ts` |
| The same request sent ten times at once | `server/modules/billing/api/router.test.ts` |
| A limit that ten requests at once can't pass | `insertMember` in `server/modules/membership/internal/team-repo.ts` |
| One module asking another | `server/modules/membership/usecase/add-member/index.ts` |
| One module reacting to another that doesn't know it | `server/app/events.ts` |
| A row that is its own outbox, and the sweep that reads it | `server/modules/billing/usecase/announce-cancellations/index.ts` |
| A listener that is safe to run twice | `server/modules/marketing/usecase/send-winback/index.ts` |
| Sign-in: four rules, whose order is a rule too | `server/modules/identity/usecase/sign-in/logic.ts` |
| A lockout that parallel guesses can't pass | `recordFailure` in `server/modules/identity/internal/credential-repo.ts` |
| A route that forgot to say who may call it, refused | `server/modules/identity/api/guard.ts` |
| The architecture as a test that can fail | `server/boundaries.test.ts` |
| Every business rule, and where it is enforced | `docs/business-rules.md` |
| The instructions an AI agent gets | `CLAUDE.md` |

## Licence

The code is under the MIT licence. The text of the book is not part of this repository or its licence.
