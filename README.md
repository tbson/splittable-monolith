# The Splittable Monolith

Companion code for the book *The Splittable Monolith*: a modular monolith with a functional core and an imperative shell, on Cloudflare Workers and D1.

The product is a team workspace sold by subscription. It is small on purpose: it holds what the book explains, and nothing else. [docs/product.md](docs/product.md) describes it: features, modules, tables (ERD) and what isn't built.

## This branch: Marketing leaves

On `split-marketing`, Marketing also runs as a Worker of its own (`marketing/`), with its own database. Both Workers run the same `server/modules/marketing/`. `MARKETING_WORKSPACES` in `cloudflare.config.ts` says which workspaces the new one acts for: `""` for none, `"2"` for Globex, `"all"`. The cutover, and the two emails that it would get wrong, are in `server/entry/marketing.test.ts`. The last step, removing the old side, isn't done, so turning the flag back still works.

## Run it

You need [Bun](https://bun.sh) and Node 22 or newer. No Cloudflare account.

```sh
bun install
cp .dev.vars.example .dev.vars   # the local secret that signs sessions
bun run db:migrate               # creates the local database
bun run db:migrate:marketing     # and the one of the new Worker
bun run db:seed                  # two workspaces and three people
bun run test
bun run dev
```

Open the address that `bun run dev` prints, and sign in as `owner@acme.test` with the password `demo-password`. `user@acme.test` sees the same workspace without the cancel button, and `owner@globex.test` sees another workspace.

Use Chrome or Firefox. The session cookie is for HTTPS only, and Safari may refuse it on a local address.

### Without the page

The page shows only part of the API. The rest answers to `curl`:

```sh
URL=http://localhost:5173
curl $URL/api/identity/sign-in -H 'content-type: application/json' \
  -d '{"email":"owner@acme.test","password":"demo-password"}'

# curl isn't a browser, so the answer holds a token. Copy it.
TOKEN=...

# Add someone to Acme's team.
curl $URL/api/teams/1/members -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"email":"user@acme.test"}'

# A subscription pays for one team, so a second team is refused.
curl $URL/api/teams -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"name":"Sales","subscriptionId":1}'

# Subscription 2 is Globex's. For Acme it doesn't exist.
curl -X POST $URL/api/subscriptions/2/cancel -H "authorization: Bearer $TOKEN"
```

When the subscription is cancelled, the win-back email appears in the output of `bun run dev`, and the owner's page lists it after a reload. The demo sends no real email. The refund is only recorded at first. A scheduled run every 5 minutes pays it, which also appears in the output (no real money moves), and announces again the events that were lost. To start it now:

```sh
curl -X POST "$URL/cdn-cgi/local/explorer/api/local/scheduled?worker=splittable-monolith" \
  -H 'content-type: application/json' -d '{"cron":"*/5 * * * *"}'
```

## Where to look

| To see | Open |
|---|---|
| A decision with no database in it | `server/modules/billing/usecase/cancel-subscription/core.ts` |
| The shell that carries it out | `server/modules/billing/usecase/cancel-subscription/index.ts` |
| The action that a request starts | `server/modules/billing/api/action/cancellation/cancel-subscription/index.ts` |
| An action with nothing to decide, so it has no use case | `server/modules/membership/api/action/list-teams/index.ts` |
| One result, two kinds of client: a cookie or a token | `server/modules/identity/api/action/sign-in/pres.ts` |
| A rule that only the database can hold | `cancelUnlessUnpaid` in `server/modules/billing/internal/subscription-repo.ts` |
| The same request sent ten times at once | `server/modules/billing/api/router.test.ts` |
| A limit that ten requests at once can't pass | `insertMember` in `server/modules/membership/internal/team-repo.ts` |
| One module asking another | `server/modules/membership/usecase/add-member/index.ts` |
| Every flow from start to end, across modules | `docs/flows.md` |
| One module reacting to another that doesn't know it | `server/entry/queue.ts` |
| A command as an entry point: each module writes its own rows | `scripts/first-workspace.ts` |
| A row that is its own outbox, and the sweep that reads it | `server/modules/billing/api/action/announcement/announce-cancellations/index.ts` |
| A call to a system that the product doesn't own | `server/external/email/` |
| Money that goes back after the transaction, and only once | `server/modules/billing/api/action/cancellation/pay-refunds/index.ts` |
| A listener that is safe to run twice | `server/modules/marketing/api/action/send-winback/index.ts` |
| A join that is allowed, because one module owns both tables | `findEmails` in `server/modules/marketing/internal/email-repo.ts` |
| A page typed by the server's routes | `web/src/api.ts` |
| Sign-in: four rules, whose order is a rule too | `server/modules/identity/usecase/sign-in/core.ts` |
| A lockout that parallel guesses can't pass | `recordFailureInAdvance` in `server/modules/identity/internal/sign-in-failure-repo.ts` |
| A route that forgot to say who may call it, refused | `server/modules/identity/api/guard.ts` |
| The architecture as a test that can fail | `server/boundaries.test.ts` |
| Which module depends on which, as a graph (`bun run graph`) | `scripts/module-graph.ts` |
| Every business rule, and where it is enforced | `docs/business-rules.md` |
| The instructions an AI agent gets | `CLAUDE.md` |

## Deploy it

This puts the app in your own Cloudflare account, for you to try. It has no sign-up and no password reset.

1. Sign in to Cloudflare, then create the database and the queue:

   ```sh
   bunx cf auth login
   bunx cf d1 create --name splittable-monolith
   bunx cf queues create --queue-name splittable-monolith-events
   ```

2. Put the new database's id in `REMOTE_D1_ID` in `cloudflare.config.ts`, and create its tables:

   ```sh
   D1_ID=...
   bunx cf d1 migrations apply $D1_ID --dir server/migrations
   ```

3. Give the app its own secret, in a file that git ignores, and deploy:

   ```sh
   echo "SESSION_SECRET=$(openssl rand -hex 32)" > .prod.vars
   bun run deploy
   ```

4. Create the first workspace with you as its owner, and the win-back email's template. This prints your password, once:

   ```sh
   bunx cf d1 query $D1_ID --sql "$(node scripts/first-workspace.ts you@example.com)"
   ```

Never run `db:seed` for a deployed app: everybody knows its password.

## Licence

The code is under the MIT licence. The text of the book is not part of this repository or its licence.
