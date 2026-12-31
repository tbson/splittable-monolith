# The Splittable Monolith: companion code

The code of a book. A reader must be able to follow every file, so keep it small and build only what a chapter needs.

## Module layout

`server/modules/<name>/` has up to five folders. `server/boundaries.test.ts` enforces the imports.

- `schema/`: Drizzle tables. May import another module's `schema/`, only to declare a foreign key.
- `shared-logic/`: Pure logic that several cores of the module share. It answers a question for them and decides nothing. SQL stays in `internal/`.
- `internal/`: Queries. The only place that queries, and only the module's own tables.
- `usecase/<name>/`: The business that an action carries out when there is something to decide. `index.ts` is the shell, with the types it takes and returns. Beside it is `core.ts`, or `core/decide-<what>.ts` for each of several decisions. It has always both: without a core there is nothing to decide, so it is an action. It takes plain values and knows no request, status or cookie. Never imports another use case.
- `api/`: The door. The only folder that other modules, `server/entry/` and `scripts/` may import. A module has only the files it needs:
  - `index.ts`: For other modules. It may offer the work of the module's own actions. No module imports another module's action.
  - `router.ts`: Which request starts which action, and who may. It holds every route of the module and answers none itself.
  - `action/<name>/`: What an entry point starts. A folder without an `index.ts` is a flow: `action/<flow>/<name>/`. See "Actions" and "Flows" below.

`server/entry/` holds the entry points, where work starts: `http.ts` (a request), `queue.ts` (an event) and `cron.ts` (the schedule). Each one receives, then starts an action: `http.ts` through the module's router, the other two directly. No rules, no queries. Modules meet there. Modules never import it.

A command that a person types is an entry point too, when it does the product's work: `scripts/first-workspace.ts`. It runs on a person's computer, outside the app, so it lives in `scripts/`. The same rule applies: it reads the arguments, starts the modules' actions and prints the result. The other scripts are tools for developers. `seed.ts` writes demo data, so it may look behind the doors, like `server/test/`.

`server/external/<service>/` holds every call to a system we don't own, in a folder named for the job (`email`, not the company). `interfaces.ts` says what we need, in our words. The adapter is the only file that knows the company. `index.ts` is the door, the only file to import. No business rules, no module, no database. `EXTERNAL_USERS` in `server/boundaries.test.ts` lists the modules that may use a service, and `fetch(` is refused everywhere else.

Modules never form a cycle. `DEPENDS_ON` in `server/boundaries.test.ts` lists who may depend on whom. A new dependency is a decision: ask before you add one.

A module is named after a domain or an activity (Billing), a table after things you can count (`invoices`).

## Actions

- An action is one start and one run. A request, a message, the schedule and a command each start one. It translates what arrived, gets the work done and answers.
- An action has one use case or none. Listing the teams has none. A Create with no decision in it has none either, until the day it has to decide something.
- An action never makes a business decision. "Not found", a refusal by a constraint and the order of the steps aren't decisions of its own. The sign of a missing core: three or more `if`s that compare facts and each answer a different "no".
- `index.ts` exports `<name>Action`, `vldt.ts` checks the shape of the input, and `pres.ts` turns the result into a response. An action that a request doesn't start has only `index.ts`.
- Only the function that ends in `Action` touches the request. Every step below it takes plain values, so it can move to another service.
- An action holds no query: it calls `internal/`, or its use case.
- Once an action has a use case, all of its business work is in there. The action only translates: it reads the member, the input or a cookie, calls the use case and presents the result. A business step left in the action is missing from the use case's story, and is skipped by the next action that starts the same use case.
- A CRUD action lies flat: `list-teams`, `create-team`. There is no `team/` folder, because `router.ts` already shows what you can do with a team. When changing a field has a consequence, it isn't an update: `lock-user`, never `update-user` with a status.

## Flows

- A flow is all the actions that together satisfy one need, of a user or of the business. It ends when the need is satisfied. How big is one need? Ask after each action: if everything stopped here, would they have what they came for?
- Its actions may follow an order, offer different ways to the same end, or wait for somebody else. The next step is always another action, never a second use case in the same one.
- Two or more actions of a flow in one module share a folder: `api/action/cancellation/pay-refunds/`. It holds only actions, has a noun for its name, and is never a topic (`team/`). One that is alone in its module, or serves several flows, stays at the top level. `usecase/` stays flat.
- `docs/flows.md` shows every flow: whose need, its actions in order, what starts each one, and what remembers it in between. Update it in the same commit. `server/flows.test.ts` checks that the folders and the page agree, but not that the actions serve one need: a person must.
- What happens next is saved in a row, so a later action finds it.

## Use cases

- Load the facts, decide, carry out the decision.
- `core.ts` exports `decide(facts): Decision`. It is pure: no waiting, no clock, no database. The time is a fact, so the shell passes `now`.
- The use case has the plain name (`deleteTeam`), and its action adds a word (`deleteTeamAction`). A query says what it does to the table: `deleteTeamRow`, `deleteTeamRows`, `find…`.
- The shell is a `switch` on the decision's `kind` that returns in every case.
- A rule that must hold while others write goes in the database: a constraint, or a conditional write that reports its outcome.

## Events

- A module that needs another to do something later announces a fact in the past (`subscription.cancelled`), typed in its own `api/events.ts`. It never learns who listens.
- `server/entry/queue.ts` says who reacts. A listener is an action in the reacting module.
- A message may be lost or arrive twice. So the row that changed records whether it was announced, a sweep repeats what wasn't, and every listener is safe to repeat.

## Access

- Every route has a marker: `pub()` for anyone, `signedIn()` for any member, `owner()` for the workspace's owner. The guard refuses a route without one.
- The workspace comes from the session (`c.get("member")`), never from the request.
- A repository function that takes an id from outside takes `workspaceId` too.

## Errors

- A failure the business knows about is returned as `{ error: code }`, with `params` when the message needs a value. A use case or an action names its errors with `ErrOf`. Bugs and outages are thrown.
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

- Code does the right thing and tells the right story. A glance at an action, or at a use case (`index.ts` and `core.ts`), must be enough to say what it does, without opening the functions it calls. Technical words are fine; a step, an order or an outcome that misleads is not.
- `#server/...` for another folder, `./` for the same folder, never `../`.
- A function that writes has a verb that says so (`cancelUnlessUnpaid`).
- An outcome with more than one meaning is a union of names, not a boolean.
- Say it in the positive: `isActive`, not `isNotActive`. Never negate a group: `a < 5 || b`, not `!(a >= 5 && !b)`. The same goes for SQL. One plain negative (`if (!member) return`, `NOT EXISTS`) is fine.
- Tests run on the real D1 engine (`server/test/db.ts`). A rule held by the database gets a test with requests in parallel.
- Actions and use cases import their functions. They take one as a last parameter for two reasons only: a test must replace a call to a system we don't own (`{ sendEmail } = deps` in `send-winback`), or step in between two steps (`{ findSubscription } = deps` in `cancel-subscription`). Never use it to fake a repository: only the database proves a data rule.

## Check your work

`bun run typecheck`, `bun run test` and `bun run build`.
