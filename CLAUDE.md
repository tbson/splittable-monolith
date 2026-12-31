# The Splittable Monolith: companion code

The code of a book. A reader must be able to follow every file, so keep it small and build only what a chapter needs.

## Module layout

`server/modules/<name>/` has up to five folders. `server/boundaries.test.ts` enforces the imports.

- `schema/`: Drizzle tables. May import another module's `schema/`, only to declare a foreign key.
- `shared-logic/`: Pure logic that several use cases of the module share. It answers a question for their cores and decides nothing. SQL stays in `internal/`.
- `internal/`: Queries. The only place that queries, and only the module's own tables.
- `usecase/<name>/`: `index.ts` (the shell and its handler, and the types it takes and returns), `vldt.ts` (the shape of the input) and `pres.ts` (the result as a response) when a request starts it, and `core.ts` when there are rules. Never imports another use case.
- `api/`: The door. The only folder that other modules, `server/entry/` and `scripts/` may import. A module has only the files it needs:
  - `index.ts`: For other modules.
  - `router.ts`: For HTTP requests.
  - `task/<purpose>.ts`: For work that starts without one: a message, the schedule, a command. A task hands over a use case, or carries out a command in a few steps that call `internal/`. `server/entry/` starts only the first form, `scripts/` may start both, and no module imports a task. No query and no business rule in it: when a task has to decide something, it becomes a use case.

`server/entry/` holds the entry points, where work starts: `http.ts` (a request), `queue.ts` (an event) and `cron.ts` (the schedule). Each one receives, then goes through a module's `api/`: `http.ts` to its router, the other two to its tasks. No rules, no queries. Modules meet there. Modules never import it.

A command that a person types is an entry point too, when it does the product's work: `scripts/first-workspace.ts`. It runs on a person's computer, outside the app, so it lives in `scripts/`. The same rule applies: it reads the arguments, starts the modules' tasks and prints the result. The other scripts are tools for developers. `seed.ts` writes demo data, so it may look behind the doors, like `server/test/`.

`server/external/<service>/` holds every call to a system we don't own, in a folder named for the job (`email`, not the company). `interfaces.ts` says what we need, in our words. The adapter is the only file that knows the company. `index.ts` is the door, the only file to import. No business rules, no module, no database. `EXTERNAL_USERS` in `server/boundaries.test.ts` lists the modules that may use a service, and `fetch(` is refused everywhere else.

Modules never form a cycle. `DEPENDS_ON` in `server/boundaries.test.ts` lists who may depend on whom. A new dependency is a decision: ask before you add one.

A module is named after a domain or an activity (Billing), a table after things you can count (`invoices`).

## Use cases

- Load the facts, decide, carry out the decision.
- `core.ts` exports `decide(facts): Decision`. It is pure: no waiting, no clock, no database. The time is a fact, so the shell passes `now`.
- The use case keeps the plain name (`deleteTeam`). A query says what it does to the table: `deleteTeamRow`, `deleteTeamRows`, `find…`.
- No rules, no `core.ts`.
- The shell is a `switch` on the decision's `kind` that returns in every case.
- A rule that must hold while others write goes in the database: a constraint, or a conditional write that reports its outcome.

## Events

- A module that needs another to do something later announces a fact in the past (`subscription.cancelled`), typed in its own `api/events.ts`. It never learns who listens.
- `server/entry/queue.ts` says who reacts. A listener is a use case in the reacting module, handed over by a task.
- A message may be lost or arrive twice. So the row that changed records whether it was announced, a sweep repeats what wasn't, and every listener is safe to repeat.

## Access

- Every route has a marker: `pub()` for anyone, `signedIn()` for any member, `owner()` for the workspace's owner. The guard refuses a route without one.
- The workspace comes from the session (`c.get("member")`), never from the request.
- A repository function that takes an id from outside takes `workspaceId` too.

## Errors

- A failure the business knows about is returned as `{ error: code }`, with `params` when the message needs a value. A use case names its errors with `ErrOf`. Bugs and outages are thrown.
- Responses are built by `ErrUtil.json`: `{ error, params }`, never a message. A new code needs a message in `server/i18n/en.ts`, which the web client writes through `ErrUtil.message`.
- `pres.ts` maps codes to statuses with a `Record`, never a chain of `if`s.

## Web client

- `web/src/` is React, built by Vite and served by the same Worker. It takes only types from the server (`AppType`), plus `ErrUtil` for the messages of errors. The boundary test checks this.
- It calls the API through `api` in `web/src/api.ts`. It branches on an error's code (`codeOf`) and shows its message (`messageOf`), never a wording of its own.
- It holds no business rules. Hiding a button is a courtesy: the server refuses anyway.

## Business rules

Read `docs/business-rules.md` before you add or change a rule, and update it in the same commit. `server/business-rules.test.ts` fails when a place named under "Enforced in" no longer exists. Never invent a rule: ask.

## Queries

- Write plain SQL in Drizzle's `` sql`...` ``, with `db.all`, `db.get` and `db.run`. Drizzle's query builder isn't used, so a reader needs to know only SQL. Drizzle describes the tables and generates the migrations.
- Each `${value}` is sent as a parameter. Never build SQL from strings, and never use `sql.raw`.
- Several statements that belong together go through `batch` in `server/db/client.ts`: all or none.
- The compiler doesn't check SQL, so every query needs a test that runs it.
- Dates are milliseconds in the database: pass `now.getTime()`, and turn a result back with `new Date(...)`.

## Database changes

Change only the tables in `schema/`. A person generates the migration (`bun run db:makemigrations --name <name>`), reads the SQL and applies it (`bun run db:migrate`). Never write or edit `server/migrations/`.

## Style

- Code does the right thing and tells the right story. A glance at a use case (`index.ts` and `core.ts`) must be enough to say what it does, without opening the functions it calls. Technical words are fine; a step, an order or an outcome that misleads is not.
- `#server/...` for another folder, `./` for the same folder, never `../`.
- A function that writes has a verb that says so (`cancelUnlessUnpaid`).
- An outcome with more than one meaning is a union of names, not a boolean.
- Say it in the positive: `isActive`, not `isNotActive`. Never negate a group: `a < 5 || b`, not `!(a >= 5 && !b)`. The same goes for SQL. One plain negative (`if (!member) return`, `NOT EXISTS`) is fine.
- Tests run on the real D1 engine (`server/test/db.ts`). A rule held by the database gets a test with requests in parallel.
- A use case imports its functions. It takes one as a last parameter for two reasons only: a test must replace a call to a system we don't own (`{ sendEmail } = deps` in `send-winback`), or step in between two steps (`{ findSubscription } = deps` in `cancel-subscription`). Never use it to fake a repository: only the database proves a data rule.

## Check your work

`bun run typecheck`, `bun run test` and `bun run build`.
