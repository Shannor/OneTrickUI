---
name: testing-ui
description: Risk-based testing standards for OneTrickUI (Vitest + Testing Library + React Router v7). Use whenever writing, updating, or reviewing tests for routes, loaders, actions, layouts, server auth/caching helpers, hooks, or UI components in OneTrickUI.
---

# Testing OneTrickUI

Write tests that catch regressions users or operators would actually hit. Prefer fewer, deeper behavioral tests over 1–2 line render smoke tests.

## Coverage Priorities (Highest Risk First)

Always test these boundaries when adding or modifying them:

1. **Auth, cookies, and authorization (`app/.server/auth.ts`, `app/routes/profile-state.tsx`)**
   - Owner vs. signed-in viewer vs. anonymous visitor branches.
   - Expired token refresh success, API error, network rejection, and synthetic-token non-refresh.
   - `Set-Cookie` emission, cache-control eligibility (`markPublicCacheable` / `optOutPublicCache`), and `shouldRevalidate` rules.
2. **Route actions & server mutations (`app/actions/*`)**
   - Unauthenticated rejection, missing/invalid form fields, API error passthrough, empty-data handling, auth headers (`Authorization`, `X-User-ID`, `X-Membership-ID`), and same-origin `redirectBack` behavior.
   - Exercise real cookie round-trips (`setPreferences`/`getPreferences`, `themeSessionResolver`, `setAuth`/`getAuth`) instead of mocking session storage.
3. **Navigation & layout glue (`app/layouts/*`, `app/routes/*`)**
   - Inspecting another player vs. own profile navigation URLs, cached character fallbacks, error/404 states, and logout/navigation actions.
4. **Stateful UI flows & pure domain logic (`app/components/*`, `app/hooks/*`, `app/lib/*`)**
   - Multi-step dialogs, optimistic/in-flight guards, stale-data recovery, keyboard/accessible interaction, and edge-case calculations.

## Wiring Real Actions in Mutation UI Tests

Never stub `/action/*` routes with hand-written inline fakes in dialog or form tests—inline stubs hide field-name drift, serialization bugs, and action error-shape regressions.

- Mount the **real** imported `action` from `~/actions/*` on the `/action/*` route inside `createMemoryRouter` (or `createRoutesStub`), passing a `RouterContextProvider` in `context`.
- Mock only the outer server boundaries: `getAuth` from `~/.server/auth` and the called SDK function(s) from `~/api`.
- Submit forms through real UI interactions (`userEvent.click`, `userEvent.type`, `userEvent.clear`, `userEvent.selectOptions`) instead of asserting `querySelector('input[name=...]')` attributes without submitting.
- Assert both the downstream `~/api` request payload/headers and the user-visible outcome (redirect path, toast, inline `role="alert"`, or dialog dismissal).
- When an action calls a cookie-gated helper like `loadPlayerGoals`, set `request.headers.set('Cookie', '__auth_session=test')` in the route action wrapper so the real helper runs down to `~/api`.

## What to Avoid

- **Compliance-only render smoke tests:** Do not add a test file for a trivial presentational wrapper just to raise file count; cover it through the route or parent flow that uses it.
- **Redundant leaf-component suites:** When a feature panel or route test (e.g., `fireteam.test.tsx`, `map-telemetry-panel.test.tsx`, `metrics-trend-panel.test.tsx`) already renders and exercises child components end-to-end, do not maintain parallel leaf-component test files that duplicate the same rendering and interaction assertions. Keep standalone unit tests only for pure domain/formatting logic or complex reusable widgets with independent state machines, and delete obsolete leaf test files once their unique edge cases are covered by the parent suite.
- **Tailwind utility class assertions:** Do not assert Tailwind utility classes (`toHaveClass('font-bold', 'tabular-nums', 'grid-cols-2', 'min-h-11', 'border-yellow-500', ...)`) in Vitest unit tests. Assert semantic roles, `aria-*` attributes, `data-*` states (`data-enhanced`, `data-catalyst`, `data-left-early`), and visible text in Vitest, and verify real layout/overflow/hydration invariants in Playwright (`e2e/ssr-smoke.spec.ts`). Only use `toHaveClass` when verifying caller-supplied custom `className` prop forwarding on a reusable component.
- **Over-mocking & child-component stubs:** Never `vi.mock` child UI components (such as `CondensedLoadout`, `ClassStats`, `AppBreadcrumbs`, or `ChangelogModal`) just to isolate a route or layout render—mocking children hides real prop-contract and integration bugs. Restrict mocks to outer I/O boundaries (`~/api`, `~/.server/auth`, OAuth/IAP, Firebase subscriptions, toast side effects).
- **`fireEvent` for user interactions:** Prefer `@testing-library/user-event` over `fireEvent` for clicks, typing, selects, menus, and keyboard flows so focus, disabled states, and pointer behavior are genuinely exercised.
- **Unwrapped router updates:** Wrap direct `router.navigate(...)` calls in `await act(async () => ...)` and provide `HydrateFallback: () => null` on memory routes with async loaders so test output stays warning-free.
- **Type-escape casts (`as any`, `as never`, `as unknown as`):** ESLint enforces `no-restricted-syntax` errors on `as any` and `as never` across `app/**/*.test.{ts,tsx}` and `app/test/**/*.{ts,tsx}`. Never hide OpenAPI contract drift behind double casts (`as unknown as`) either—use the shared typed fixture builders under `app/test/` so `npm run gen-api` contract changes surface immediately in `npm run typecheck`.

## Shared Typed OpenAPI Fixture Builders (`app/test/`)

Keep all mocked `~/api` payloads, SDK results, and React Router loader/action arguments strictly typed against generated OpenAPI schemas using the shared builders in `app/test/`:

- **`~/test/api-helpers`**: `apiOk(data, status?)`, `apiError(error, status?)`, `makeOneTrickError`, `makeAuthResponse`, `makeCharacter`, `makeProfile`, `makeUser`, `makeFireteamMember`, `makeColor`.
- **`~/test/router-helpers`**: `makeRouterContext`, `makeRouteArgs`, `makeLoaderArgs`, `makeActionArgs`, `makeFormRequest` (backed by real `RouterContextProvider` instead of `new Map()`).
- **`~/test/loadout-fixtures`**: `makeSnapshot`, `makeSimilarSnapshot`, `makeItemSnapshot`, `makeItemProperties`, `makeBaseItemInfo`, `makeGunStat`, `makeSocket`, `makePerk`, `makeClassStat`, `makeDamageInfo`.
- **`~/test/session-fixtures`**: `makeSession`, `makeSessionDetail`, `makeSessionMatch`, `makeSessionCompanion`, `makeSessionLoadout`, `makeSessionLoadoutWeapon`, `makeActivityHistory`.
- **`~/test/telemetry-fixtures`**: `makeCharacterTelemetry`, `makeTelemetryMatch`, `makeTelemetryWeaponSummary`, `makeTelemetrySnapshotSummary`, `makeCharacterBaseline`, `makeCharacterGoals`, `makePlayerGoal`.

### Authoring Conventions

- Always return the exact generated `~/api` type (`Date` objects for timestamp fields, `bigint` for hashes/stat values, valid union members like `Session['status'] = 'pending' | 'complete'` and `SimilarityTier = 'high' | 'base'`).
- Prefer `apiOk(...)` and `apiError(makeOneTrickError(...), status)` when mocking `~/api` SDK functions so `request`, `response`, and `OneTrickError.status` match `@hey-api/client-fetch`'s `RequestResult`.
- For React Router route components under test, prefer `createRoutesStub` (from `react-router`) or a narrow typed props helper (`loaderData` + `params` checked against `Route.ComponentProps`) rather than `as unknown as ComponentProps<typeof Route>` over partial shapes.
- When a new OpenAPI schema is needed across multiple tests, add a named builder (`make<Type>(overrides?: Partial<Type>): Type`) to the matching module under `app/test/` instead of duplicating inline object literals.

## SSR & CI Build-Audit Invariants

- **Never silently skip an artifact check in CI:** If a test audits a build artifact (such as `build/server/index.js` in `server.test.ts`), guard the optional local fallback with an explicit strict flag (`REQUIRE_SERVER_BUILD_AUDIT=true`) and run `npm run verify:server-bundle` directly in the CI job that builds the artifact. Never let `if (fs.existsSync(...))` silently turn a CI check into a no-op across separate jobs.
- **Production-only server imports:** `server.js` must only import Node builtins, relative modules, or declared `package.json` `dependencies`. Emitted JS chunks under `build/server/` may additionally import direct non-dev dependencies lifted from packages listed in `vite.config.ts`'s `ssr.noExternal`. When adding server-side imports, verify locally with `npm run build && npm run verify:server-bundle`.
- **Keep `app/entry.server.tsx` covered:** Any change to streaming readiness (`onShellReady` vs `onAllReady`), `HEAD` handling, timeout aborts, or `evlog` stream error logging must be covered in `app/entry.server.test.tsx`.

## Playwright SSR Smoke Suite (`e2e/`)

Use `e2e/ssr-smoke.spec.ts` (backed by `e2e/fixture-api-server.mjs` and `e2e/start-smoke-servers.mjs`) to verify real production SSR + client hydration invariants that `jsdom` cannot detect:

- Runs against the real production build (`npm run build && npm run test:e2e`) on desktop (`1440x900`) and mobile (`390x844`) Chromium viewports.
- Enforces HTTP 200 SSR responses, zero console errors, zero uncaught page errors, zero React hydration warnings, zero failed local requests, and zero horizontal overflow (`scrollWidth <= innerWidth + 1`).
- Keep the CI smoke suite lean (core routes and critical post-hydration interactions) and offline-deterministic via `e2e/fixture-api-server.mjs` (local `/logo.svg` assets, no external CDN calls).

## Verification

Run targeted tests while iterating, then verify the full suite before handoff:

```bash
npx vitest run <path/to/file.test.ts>
npm test
npm run typecheck
npm run lint
npm run build && npm run verify:server-bundle && npm run test:e2e
```
