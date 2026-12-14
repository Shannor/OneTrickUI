# CI and merge checks

GitHub Actions runs automated verification for `OneTrickUI` in `.github/workflows/ci.yml` under the `CI` workflow name, and an active GitHub repository ruleset requires all four `CI` checks to pass before merging to `main`.

## Workflow triggers and checks

The `CI` workflow runs on:

- `pull_request` targeting `main` (`opened`, `synchronize`, and `reopened`), so every new pull request commit is verified before merge. Retargeting an existing pull request's base branch to `main` emits `edited` rather than `synchronize` (`edited` is omitted so title or description edits do not re-run or skip required check runs); push a commit (or rebase onto `main`) or close and reopen the pull request to trigger `CI` on that head commit.
- `push` to `main`, so every merge or update to `main` is verified on the default branch.

Each job checks out the candidate commit with `persist-credentials: false`, sets up Node.js `26.13.1` with npm cache enabled, installs locked dependencies with `npm ci`, and reports as an independent GitHub Actions check run:

| Check run   | Command                                                                                      | Purpose                                                              |
| ----------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `lint`      | `npm run lint`                                                                               | Runs ESLint across TypeScript and React components and hooks.        |
| `typecheck` | `npm run typecheck`                                                                          | Runs `react-router typegen` and `tsc` static type checking.          |
| `build`     | `npm run build`                                                                              | Verifies a clean production client and SSR server bundle.            |
| `test`      | `npm test -- --reporter=default --reporter=junit --outputFile.junit=test-results/vitest.xml` | Runs the Vitest suite and uploads `vitest-report` even on test fail. |

## Required merge checks on `main`

`Shannor/OneTrickUI` enforces merge gates through two active GitHub repository branch rulesets targeting `~DEFAULT_BRANCH` (`main`) with empty `bypass_actors`:

- **`Basic`** — Blocks branch deletion (`deletion`) and force-pushes (`non_fast_forward`).
- **`CI`** — Enforces `required_status_checks` pinned to the GitHub Actions app (`integration_id: 15368`) for:
  - `lint`
  - `typecheck`
  - `build`
  - `test`

`strict_required_status_checks_policy` is kept `false` so unrelated merges to `main` do not force open pull requests (or `preview`-labeled branches) through extra merge-commit rebuilds, while pushes to `main` still run the full `CI` suite immediately after every merge.

### Cross-repository CI convention

`Shannor/OneTrickUI` and `Shannor/OneTrick` follow a shared workflow and ruleset convention so reviewers and automation see consistent status checks across frontend and backend pull requests (`Shannor/OneTrickUI` enforces both the `CI` workflow and the `CI` ruleset today; `Shannor/OneTrick` adopts the matching `CI` ruleset once all backend `CI` jobs land on `main`):

1. Workflow file `.github/workflows/ci.yml` named `CI` triggering on `pull_request` (`branches: [main]`) and `push` (`branches: [main]`).
2. Read-only default `permissions` (`contents: read`) and `actions/checkout@v5` with `persist-credentials: false`.
3. Short lowercase check names per concern (`lint`, `build`, `test`, plus repository-specific checks such as `typecheck` in `OneTrickUI` and Firestore emulator `e2e` checks in `OneTrick`).
4. An active repository branch ruleset named `CI` on `~DEFAULT_BRANCH` requiring each `CI` check context pinned to GitHub Actions (`integration_id: 15368`) with no bypass actors.

## Coexistence with UI preview and cleanup workflows

The branch preview workflows (`Preview PR deploy request`, `UI preview`, `Preview PR cleanup request`, and `Request preview cleanup`) operate independently of `CI`:

- Both pull request request workflows emit the `Request preview` check run and require a same-repository pull request targeting `main` (`head.repo.full_name == github.repository`), concluding `skipped` for fork pull requests or non-matching events:
  - **`Preview PR deploy request`** (`labeled`, `synchronize`, `reopened`) — Succeeds when the `preview` label is added or when a pull request already carrying `preview` is updated or reopened; concludes `skipped` on unlabeled pull requests or when a different label is added.
  - **`Preview PR cleanup request`** (`closed`, `unlabeled`) — Succeeds when a pull request carrying `preview` is closed or when the `preview` label is removed (so `unlabeled` runs succeed after the label is gone); concludes `skipped` when closing an unlabeled pull request or removing a different label.
- Because `Request preview` is excluded from the `CI` ruleset's `required_status_checks`, pull requests where `Request preview` concludes `skipped` merge cleanly once the four `CI` checks succeed.
- Because `UI preview` and `Request preview cleanup` execute via `workflow_run` on `main` without pushing commits or modifying branch refs on `main`, neither `Basic` nor `CI` blocks preview deployments or backend-coordinated preview cleanup dispatches.
