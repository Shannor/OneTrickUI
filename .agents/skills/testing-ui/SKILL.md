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

## What to Avoid

- **Compliance-only render smoke tests:** Do not add a test file for a trivial presentational wrapper just to raise file count; cover it through the route or parent flow that uses it.
- **Over-mocking:** Avoid mocking child components, `localStorage`, or React Router primitives unless an external boundary (network `~/api`, OAuth/IAP, Firebase subscriptions) requires isolation.
- **Unwrapped router updates:** Wrap direct `router.navigate(...)` calls in `await act(async () => ...)` and use `userEvent` over `fireEvent` for clicks, menus, and form interaction so tests stay warning-free and realistic.
- **Silent `as any` fixture drift:** Keep test fixtures typed against generated `~/api` types (`AuthResponse`, `Profile`, `Awaited<ReturnType<typeof fn>>`) rather than casting arbitrary shapes with `as any`.

## Verification

Run targeted tests while iterating, then verify the full suite before handoff:

```bash
npx vitest run <path/to/file.test.ts>
npm test
npm run typecheck
npm run lint
```
