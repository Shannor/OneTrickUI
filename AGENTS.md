# Project: Webapp React SPA

## Technology Stack

- **Language**: Typescript
- **UI Framework**: React
- **Style Library**: Shadcn & Tailwind
- **Build Tool**: npm
- **Testing Framework**: Testing Library
- **Architecture**: React Router Framework SSR with OpenAPI Generation.

## Setup and Build Commands

To set up and build the project, run the following commands in the terminal:

- **Install dependencies**: `npm run install`
- **Run tests**: `npm run test`
- **Format code**: Prettier
- **Lint code**: `npm run lint`
- **Generate Theme**: `npm run theme`
- **Generate API**: `npm run generate`
- **Run Dev**: `npm run start`

## General Instructions

- Prirotize Mobile design with useful breakpoints all the way up to 4k displays as well.
- Follow `.agents/skills/testing-ui/SKILL.md`: prioritize behavioral regression tests for auth, route loaders/actions, layouts, hooks, domain logic, and stateful UI flows over thin render-only smoke tests.
- Prioritize code readability, maintainability and composibiltiy of components.
- **Only** used named exports instead of default exports for all components and functions.
- The brand is "1 Trick", never "One Trick".
- Do not add unnecessary or useless code comments.
- Do not add comments to separate inline component sections in JSX. If a component section requires a comment to separate it, extract it into a separate composable component instead. The goal is always composability.

## Specific Instructions for this Project

- Project has a custom setup for tailwind. Check `tailwind.config.ts`
- All components and functions should be named exports and not default exports.
- Add useful meta tags to all route tsx files/components.
- This project uses generated endpoints for OpenAPI to gap data. It can be found in the `api` folder.

## Styling

- Use tailwind and breakpoints for mobile friendly designs.
- Never use cards inside of cards in design.

## Issue & Project Tracking (YouTrack)

- `Shannor/OneTrick`, `Shannor/OneTrickUI`, and `Shannor/OneTrick-Scripts` track all work in **YouTrack** under the **One Trick (`OT`)** Kanban board (`https://gruntt.youtrack.cloud/agiles/218-1/current`) — do **not** create new GitHub Issues.
- Use the `youtrack` CLI (`/opt/homebrew/bin/youtrack`, see the `youtrack-cli` skill) to read, create, and transition tickets:
  - Set `Subsystem` to `UI` (for `OneTrickUI`), `Backend` (for `OneTrick`), `Full-Stack` (cross-repo), or `Scripts` (for `OneTrick-Scripts`).
  - Set initial `Stage` to `Backlog` (or `Ready` when actionable): `youtrack issue create --project OT --summary "..." --custom-fields '{"Stage":"Backlog","Subsystem":"UI"}' --description-file -`.

### Branching, Commits & Automatic Stage Sync

- **Branch naming**: Always include the YouTrack ticket ID in branches using `<type>/ot-<id>-<short-slug>` (or `<type>/ot-<id>`), where `<type>` is `feat`, `fix`, `refactor`, `perf`, `chore`, or `docs` (e.g., `feat/ot-5-open-in-dim`, `fix/ot-16-mid-session-comp`).
- **Pull Request titles**: Prefix every PR title with `[OT-<id>]: ` so the ticket is immediately scannable and YouTrack attaches PR status events automatically (e.g., `[OT-54]: Add fireteam overview`).
- **Commits**: Include `OT-<id>` in commit subjects (e.g., `feat(loadouts): ... (OT-5)`) so YouTrack's GitHub VCS integration attaches commits to the ticket.
- **Automated Kanban transitions** (via the `One Trick GitHub Stage Sync` workflow attached to project `OT`):
  - First pushed commit referencing `OT-<id>` moves `Backlog` / `Ready` -> **`In Progress`**.
  - Opening a PR referencing `OT-<id>` moves `Stage` -> **`In Review`** (unless already `Done`).
  - Merging the PR moves `Stage` -> **`Done`** (closing/declining an `In Review` PR moves it back to **`In Progress`**).

## Notable Libraries Used

- React
- Typescript
- Shadcn/Tailwind
- Testing-Library
- Vite

<!-- evlog:start -->
## Logging with evlog

This project uses [evlog](https://evlog.dev). Follow these rules when you add or change logging.

**One wide event per operation.** A request, a job, a user action — each produces exactly one
event carrying everything about it. Not one log line per step.

- Get the request logger with `useLogger()` inside a request handler.
- Add context as you learn it: `log.set({ user: { id, plan }, cart: { items, total } })`.
- Group related fields into objects. Never flat abbreviations like `{ uid, n, t }`.
- Never pass a raw body — `log.set({ user: body })` leaks passwords. List fields explicitly.
- Do not time anything by hand; the duration is computed when the event emits.
- `log.debug()` is for step detail and is stripped from production builds.

**Errors are structured, never bare.**

```ts
throw createError({
  message: 'Payment failed',
  status: 402,
  why: 'Card declined by the issuer',
  fix: 'Use a different payment method',
  internal: { correlationId },   // drains only — never reaches the client
})
```

Never `throw new Error(...)`. Never `console.error(e); throw e` — use `log.error(e)`.
When the same error appears in three or more places, promote it to `defineErrorCatalog()`.

**Sensitive actions get an audit trail.** Call `log.audit({ action, actor, target, outcome })`
on anything that changes permissions, money, or personal data. Audit entries are never sampled.

**Never log** passwords, tokens, API keys, full card numbers, or session JWTs. Redaction is on
in production, but it is a safety net — not a substitute for choosing the fields yourself.

Check coverage with `npx @evlog/cli map --no-write`. Diagnose setup with `npx @evlog/cli doctor`.
Deeper guidance is in the `review-logging-patterns` skill — read it before a logging change.
<!-- evlog:end -->

## Publish ticket bot changes through GitHub

Use the 1 Trick Ticket Bot GitHub App for bot-authored commits and PRs. Finish verification in the ticket worktree, then stage the exact files reviewed for publication. Run the publisher from that worktree before creating a local commit. Existing human Git workflows still apply to human-authored changes.

- The runner provides `OP_SERVICE_ACCOUNT_TOKEN` to the 1Password CLI. Configure `ONETRICK_APP_ID`, `ONETRICK_APP_INSTALLATION_ID`, and `ONETRICK_APP_KEY_DOCUMENT` (a `vault/document` reference) in the runner. Keep the PEM and service account token out of source, arguments, and logs.
- The current App ID is `6127270` and its installation ID is `190709996`. The 1Password document reference is `Gruntt/q47wrwv3ytmbrkz7qf6spxulju`. The token is provisioned separately by the runner.
- The publisher creates a repository-scoped installation token, commits the staged changes through GitHub, verifies the commit signature and tree, and opens a PR targeting `main` ready for review. Append `--draft` only when a draft is explicitly requested. Reruns preserve the state of an existing PR. Use the normal OT branch, commit, and PR title conventions. GitHub Stage Sync handles board transitions.
- Prepare the PR body in a local Markdown file. Run the appropriate command below from the ticket worktree.
- If publication stops after creating the commit, rerun with the same staged changes, headline, and PR title. The publisher checks the remote commit before continuing. If the API cannot represent a staged change, or the App needs a permission it lacks, stop and ask the repository owner to review the change.
- After successful publication, the local index still contains the staged changes. Use the published branch for further work. Close a mistaken PR and review its branch before removing or replacing it.
- To roll back the bot rollout, stop using the publisher and remove the App configuration from the runner. The repository owner can suspend the App installation to revoke access. If a secret was exposed, rotate the App key or 1Password service account token as appropriate.

```sh
node scripts/publish-ticket-pr.mjs OneTrickUI "Describe the change (OT-123)" "[OT-123]: Describe the change" /path/to/pr-body.md
```
