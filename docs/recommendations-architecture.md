# Architecture Decision Record: Modular UI Recommendation Engine

- **Status:** Accepted (dark foundation in `OT-119`; Metrics cutover in `OT-120`; Focus Loadout Coaching consumer in `OT-64`)
- **Parent:** `OT-114`
- **Repositories:** `OneTrickUI` (engine), `OneTrick` (`OT-117` cache), `cloudflare-gateway` (`OT-118` edge cache)

## Context

1 Trick computes deterministic PvP recommendations from character telemetry (`GET /users/{userId}/characters/{characterId}/telemetry`):

- Companion weapon pairings and kill share
- Exotic armor pairings
- Map fit diagnostics and pivot suggestions
- Weapon trait perk and Roll-vs-Roll comparisons (`OT-62`)
- Weapon archetype / frame comparisons (`OT-112`)
- Upcoming Focus Loadout Coaching prescriptions (`OT-64`: calibration progress, First-10 vs. Last-10 progression, `3v3` vs. `6v6` divergences, map escape hatches, and tested gear/perk tweaks)

Before this architecture, evaluation logic was split across `app/lib/metrics-gear-insights.ts`, `app/lib/metrics-perk-insights.ts`, and `app/lib/metrics-archetype-insights.ts`. Those modules duplicated match attribution, pre-merge `originalSnapshotId` resolution, performance accumulation, tie-breakers, and mode bucketing while also importing UI filter types from `app/lib/metrics-gear-filters.ts` and embedding English display strings directly in evaluator return values.

## Decisions

### 1. Unified TypeScript Engine + Server/Edge-Cached Base Telemetry

Recommendation evaluation stays in `OneTrickUI` as pure TypeScript under `app/lib/recommendations/`, fed by server- and edge-cached base telemetry payloads:

- **Interactive responsiveness:** Shipping the enriched base telemetry payload once lets Metrics re-slice across time windows, game modes, and multi-facet gear filters in memory with zero per-click network requests or repeated Firestore `aggregates` scans.
- **Single source of truth:** Insight cards stay strictly consistent with local trend charts, map tables, and filter counts without duplicating math across Go and TypeScript.
- **SSR compatibility:** Pure TypeScript functions run directly inside React Router SSR `loader`s for non-chart surfaces such as Focus Loadout Coaching (`OT-64`).
- **Backend/Edge protection:** Short-TTL caching and `CDN-Cache-Control` headers on `GET /telemetry` (`OT-117`) paired with Cloudflare Worker edge caching on unauthenticated `api.d2onetrick.com` `GET`s (`OT-118`) protect origin capacity.

#### Triggers to Revisit a Go Port

Re-evaluate moving evaluation to Go only if:

1. Non-TypeScript clients (for example, a native mobile app or standalone Discord bot) require server-computed recommendations.
2. Characters regularly exceed ~2,000 tracked matches and warrant a compacted Firestore telemetry rollup document.

### 2. Two-Stage Pure Functional Pipeline + Thin React Bridge

```mermaid
flowchart LR
  Raw["RawTelemetryInput<br/>(CharacterTelemetryResponse)"] --> StageA["Stage A: createEvaluationContext()<br/>Single-pass attribution & indexes"]
  StageA --> Ctx["EvaluationContext<br/>(indexed matches, snapshots, thresholds)"]
  Scope["GearScope<br/>(facets or snapshotId)"] --> StageB["Stage B: Evaluator modules & engine.ts"]
  Ctx --> StageB
  StageB --> Outcome["EvaluationOutcome<br/>(ready | no_finding | insufficient_sample | not_applicable)"]
  Outcome --> Client["Client Hook Bridge<br/>(2-tier useMemo + copy formatters)"]
  Outcome --> SSR["SSR Loader<br/>(direct pure call, e.g. OT-64)"]
```

- **Stage A (`context.ts` — `createEvaluationContext`):** Normalizes and indexes raw telemetry **once** per base payload. It resolves pre-merge `originalSnapshotId` gear/perk/frame/Exotic attribution, clamps weapon and precision kills, classifies `3v3` (`trials`, `competitive`) vs. `6v6` (`quickplay`, `ironBanner`) mode buckets, and builds `O(1)` lookup indexes by location, snapshot, pre-merge snapshot, weapon hash, Exotic armor hash, verified frame hash, trait perk key, roll key, and mode bucket.
- **Stage B (`engine.ts` and `Evaluator<TScope, TInsight, TGap>`):** Pure functions accepting `(ctx, scope)` and returning a discriminated-union outcome:
  - `{ status: 'ready', insight }`
  - `{ status: 'no_finding', evaluatedGames }`
  - `{ status: 'insufficient_sample', gap }`
  - `{ status: 'not_applicable' }`
- **Thin Outer Edge:** Interactive client routes bridge via two layered `useMemo` calls (`createEvaluationContext` once per payload, `evaluateAnchorGear` per filter change). SSR loaders call the pure functions directly without React hooks. Callers own English copy formatting and progress-bar presentation (for example, `9 / 15`).

### 3. Strict Purity and Boundary Rules

Every module under `app/lib/recommendations/` enforces:

- Zero `react` imports.
- Zero URL, `URLSearchParams`, or route coupling.
- Zero imports from `app/lib/metrics-gear-filters.ts`, `app/lib/metrics-gear-insights.ts`, `app/lib/metrics-perk-insights.ts`, `app/lib/metrics-archetype-insights.ts`, or `app/lib/gear-filters.ts`.
- Zero baked-in English UI copy strings in outcomes, insights, or sample gaps (callers translate structured `SampleGap` codes and counts into copy).
- Named exports only (no default exports) for predictable Vite tree-shaking.
- Plain, SSR-serializable (`turbo-stream` safe) inputs, scopes, and outcomes. Internal `ReadonlyMap`/`ReadonlySet` indexes stay inside `EvaluationContext` and never leak into evaluation results.

### 4. Route-Agnostic `GearScope`

`GearScope` supports both surfaces without knowing which route called it:

- **Metrics:** Anchors on weapon hashes, weapon types, intrinsic frames (per-slot or legacy slot-agnostic), Exotic armor, trait perk names, weapon roll keys, map location, game mode, mode bucket, and epoch-millisecond `timeWindow`.
- **Focus Loadout Coaching (`OT-64`):** Anchors directly on `snapshotId` (matching both `match.snapshotId` and pre-merge `match.originalSnapshotId` when `snapshotConfidence` is reliable) and optionally narrows by mode, mode bucket, map, or time window.

### 5. Pre-Merge Attribution & Frame Rules

`attribution.ts` centralizes the canonical match-to-gear rules:

- Matches with `snapshotConfidence` of `'noMatch'` or `'notFound'` are never attributed to a snapshot.
- When both `originalSnapshotId` and `snapshotId` exist in `snapshots`, gear slots merge per-slot (`original.slot ?? primary.slot`) so archived pre-merge builds retain exact weapons, trait perks, Power weapon, Exotic armor, and Subclass while falling back to the primary snapshot for omitted slots.
- When no snapshot weapons exist, match weapon resolution falls back to positive entries in `match.weaponKills` looked up in the top-level `weapons` dictionary.
- Weapon precision kills are clamped to `[0, weaponKills]` during Stage A so crit percentages never exceed 100% due to upstream rounding or drift.
- Non-Exotic verified weapon frames (`tierType > 0 && tierType < 6`) prefer the OpenAPI `weaponFrame` field and fall back to deprecated `intrinsicFrame` when `weaponFrame` is omitted. Exotic weapons never expose an archetype frame for comparison.
- Canonical roll keys use `${weaponHash}:${instanceId}:${sortedUniquePerkHashes}` when `instanceId` is present, and `${weaponHash}:perks:${sortedUniquePerkHashes}` otherwise.

### 6. Dark Delivery & Cutover Sequence

1. **`OT-119` (this foundation, dark):** Adds `docs/recommendations-architecture.md` and `app/lib/recommendations/` (`types.ts`, `stats.ts`, `attribution.ts`, `context.ts`, `engine.ts`, `index.ts`) with zero imports from production routes or UI components. Live Metrics behavior is unchanged.
2. **`OT-120` (Metrics cutover):** Ports Metrics companion pairing, Exotic pairing, map fit, perk/roll comparison, and archetype evaluators onto `Evaluator<GearScope, TInsight>`, wires `character-metrics.tsx` through a two-tier `useMemo` bridge, inverts `metrics-gear-filters.ts` onto the shared attribution helpers, and deletes legacy sibling insight files.
3. **`OT-64` (Focus Loadout Coaching):** Reuses `createEvaluationContext` and pure evaluators directly in SSR loaders and client components for calibration progress, learning curves, mode divergences, map escape hatches, and gear/perk tweaks.

## Consequences

- **Positive:** Single attribution and math implementation; instant filter slicing; SSR-ready outcomes without React coupling; deterministic, copy-free gap diagnostics ready for localization or custom progress UIs.
- **Trade-off:** Adds a one-time Stage A pass per telemetry payload. For typical character histories (hundreds to ~2,000 matches), this runs in a few milliseconds and amortizes across every interactive filter change.
