import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import {
  getFrameFiltersFromScope,
  getWeaponsInPerkScope,
  hasActiveGearFacet,
  normalizeTraitPerkNameKey,
  resolveEffectiveSnapshotId,
} from './attribution';
import { selectBaselineMatches, selectScopedMatches } from './context';
import {
  addMatchToAccumulator,
  compareByKdThenWinPct,
  createAccumulator,
  roundTwoDecimals,
  summarizeAccumulator,
  summarizeMatches,
} from './stats';
import type {
  EvaluationContext,
  EvaluationOutcome,
  GearScope,
  IndexedMatch,
  PerformanceAccumulator,
  PerformanceSummary,
  RecommendationThresholds,
  RecommendationWeaponSlot,
} from './types';

export type MapFitPivotKind =
  'weapon' | 'weaponType' | 'exoticArmor' | 'loadout' | 'intrinsicFrame';

export interface MapFitPivotSuggestion {
  readonly kind: MapFitPivotKind;
  readonly id: string;
  readonly name: string;
  readonly icon?: string;
  readonly tierType?: number;
  readonly slot?: RecommendationWeaponSlot;
  readonly games: number;
  readonly winPct: number;
  readonly kd: number;
}

export interface MapFitIssue {
  readonly location: string;
  readonly gearGames: number;
  readonly gearWins: number;
  readonly gearLosses: number;
  readonly gearWinPct: number;
  readonly gearKd: number;
  readonly baselineGames: number;
  readonly baselineWinPct: number;
  readonly baselineKd: number;
  readonly kdDelta: number;
  readonly winPctDelta: number;
  readonly pivot?: MapFitPivotSuggestion;
}

export interface GearMapFitInsight {
  readonly maps: readonly MapFitIssue[];
}

export interface MapFitGap {
  readonly code: 'no_eligible_maps';
  readonly minGearGamesRequired: number;
  readonly minOtherGamesRequired: number;
}

interface PivotAccumulator extends PerformanceAccumulator {
  kind: MapFitPivotKind;
  id: string;
  name: string;
  sortName: string;
  icon?: string;
  tierType?: number;
  slot?: RecommendationWeaponSlot;
}

function getExcludedSlotFilter(
  scope: GearScope,
  slot: RecommendationWeaponSlot,
): { weaponHash: string; weaponType: string } {
  if (slot === 'kinetic') {
    return {
      weaponHash: scope.kinetic?.trim() ?? '',
      weaponType: scope.kineticType?.trim() ?? '',
    };
  }
  if (slot === 'energy') {
    return {
      weaponHash: scope.energy?.trim() ?? '',
      weaponType: scope.energyType?.trim() ?? '',
    };
  }
  return {
    weaponHash: scope.power?.trim() ?? '',
    weaponType: scope.powerType?.trim() ?? '',
  };
}

function resolvePivotSortName(
  acc: Pick<PivotAccumulator, 'kind' | 'sortName'>,
  ctx: EvaluationContext,
): string {
  if (acc.sortName) {
    return acc.sortName;
  }
  if (acc.kind === 'exoticArmor') {
    return ctx.sortFallbacks?.exoticArmor ?? '';
  }
  if (acc.kind === 'loadout') {
    return ctx.sortFallbacks?.loadout ?? '';
  }
  return ctx.sortFallbacks?.weapon ?? '';
}

function resolvePrimarySnapshotId(
  match: IndexedMatch,
  snapshots: EvaluationContext['snapshots'],
): string | undefined {
  if (!match.hasReliableSnapshot || !match.snapshotId) {
    return undefined;
  }
  return snapshots[match.snapshotId] ? match.snapshotId : undefined;
}

export function isMapUnderperforming(
  kdDelta: number,
  winPctDelta: number,
  thresholds: Pick<
    RecommendationThresholds,
    'mapUnderperformKdDelta' | 'mapUnderperformWinPctDelta'
  >,
  isUndefeated: boolean,
): boolean {
  if (winPctDelta <= -thresholds.mapUnderperformWinPctDelta) {
    return true;
  }
  if (isUndefeated) {
    return false;
  }
  return (
    kdDelta <= -thresholds.mapUnderperformKdDelta &&
    winPctDelta < thresholds.mapUnderperformWinPctDelta
  );
}

export function qualifiesAsMapPivot(
  candidate: Pick<PerformanceSummary, 'kd' | 'winPct'>,
  gearStats: Pick<PerformanceSummary, 'kd' | 'winPct'>,
  thresholds: Pick<
    RecommendationThresholds,
    'pivotKdTolerance' | 'pivotWinPctTolerance'
  >,
): boolean {
  const beatsKd =
    candidate.kd > gearStats.kd &&
    candidate.winPct >= gearStats.winPct - thresholds.pivotWinPctTolerance;
  const beatsWinPct =
    candidate.winPct > gearStats.winPct &&
    candidate.kd >= gearStats.kd - thresholds.pivotKdTolerance;
  return beatsKd || beatsWinPct;
}

function pickBestPivotCandidate(
  ctx: EvaluationContext,
  accumulators: Iterable<PivotAccumulator>,
  gearStats: PerformanceSummary,
  minMapPivotGames: number,
  thresholds: Pick<
    RecommendationThresholds,
    'pivotKdTolerance' | 'pivotWinPctTolerance'
  >,
): MapFitPivotSuggestion | undefined {
  let best: MapFitPivotSuggestion | undefined;
  let bestSortName = '';

  for (const acc of accumulators) {
    if (acc.games < minMapPivotGames) {
      continue;
    }
    const summary = summarizeAccumulator(acc);
    if (!qualifiesAsMapPivot(summary, gearStats, thresholds)) {
      continue;
    }
    const candidate: MapFitPivotSuggestion = {
      kind: acc.kind,
      id: acc.id,
      name: acc.name,
      icon: acc.icon,
      tierType: acc.tierType,
      slot: acc.slot,
      games: summary.games,
      winPct: summary.winPct,
      kd: summary.kd,
    };
    const sortName = resolvePivotSortName(acc, ctx);
    if (
      !best ||
      compareByKdThenWinPct(
        { ...candidate, name: sortName },
        { ...best, name: bestSortName },
      ) < 0
    ) {
      best = candidate;
      bestSortName = sortName;
    }
  }

  return best;
}

function collectSlotWeaponPivots(
  alternativeMatches: readonly IndexedMatch[],
  slot: RecommendationWeaponSlot,
  scope: GearScope,
): {
  byWeapon: Map<string, PivotAccumulator>;
  byType: Map<string, PivotAccumulator>;
} {
  const byWeapon = new Map<string, PivotAccumulator>();
  const byType = new Map<string, PivotAccumulator>();
  const excluded = getExcludedSlotFilter(scope, slot);

  for (const match of alternativeMatches) {
    const slotWeapons = match.weapons.filter((item) => item.slot === slot);
    const seenTypes = new Set<string>();

    for (const weapon of slotWeapons) {
      const isExcludedWeapon =
        (Boolean(excluded.weaponHash) &&
          weapon.itemHash === excluded.weaponHash) ||
        (Boolean(excluded.weaponType) &&
          weapon.itemTypeDisplayName === excluded.weaponType);

      if (!isExcludedWeapon) {
        let weaponEntry = byWeapon.get(weapon.itemHash);
        if (!weaponEntry) {
          weaponEntry = {
            ...createAccumulator(),
            kind: 'weapon',
            id: weapon.itemHash,
            name: weapon.name,
            sortName: weapon.name,
            icon: weapon.icon,
            tierType: weapon.tierType,
            slot,
          };
          byWeapon.set(weapon.itemHash, weaponEntry);
        }
        addMatchToAccumulator(weaponEntry, match);
        if (!weaponEntry.name && weapon.name) {
          weaponEntry.name = weapon.name;
        }
        if (!weaponEntry.icon && weapon.icon) {
          weaponEntry.icon = weapon.icon;
        }
      }

      if (
        weapon.itemTypeDisplayName &&
        weapon.itemTypeDisplayName !== excluded.weaponType &&
        !seenTypes.has(weapon.itemTypeDisplayName)
      ) {
        seenTypes.add(weapon.itemTypeDisplayName);
        let typeEntry = byType.get(weapon.itemTypeDisplayName);
        if (!typeEntry) {
          typeEntry = {
            ...createAccumulator(),
            kind: 'weaponType',
            id: weapon.itemTypeDisplayName,
            name: weapon.itemTypeDisplayName,
            sortName: weapon.itemTypeDisplayName,
            slot,
          };
          byType.set(weapon.itemTypeDisplayName, typeEntry);
        }
        addMatchToAccumulator(typeEntry, match);
      }
    }
  }

  return { byWeapon, byType };
}

function collectExoticArmorPivots(
  alternativeMatches: readonly IndexedMatch[],
  excludedExoticHash: string,
): Map<string, PivotAccumulator> {
  const byExotic = new Map<string, PivotAccumulator>();

  for (const match of alternativeMatches) {
    const exotic = match.exoticArmor;
    if (!exotic || exotic.itemHash === excludedExoticHash) {
      continue;
    }
    let entry = byExotic.get(exotic.itemHash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        kind: 'exoticArmor',
        id: exotic.itemHash,
        name: exotic.name,
        sortName: exotic.name,
        icon: exotic.icon,
        tierType: exotic.tierType || EXOTIC_TIER_TYPE,
      };
      byExotic.set(exotic.itemHash, entry);
    }
    addMatchToAccumulator(entry, match);
    if (!entry.name && exotic.name) {
      entry.name = exotic.name;
    }
    if (!entry.icon && exotic.icon) {
      entry.icon = exotic.icon;
    }
  }

  return byExotic;
}

function collectLoadoutPivots(
  ctx: EvaluationContext,
  alternativeMatches: readonly IndexedMatch[],
): Map<string, PivotAccumulator> {
  const byLoadout = new Map<string, PivotAccumulator>();

  for (const match of alternativeMatches) {
    const snapId = resolvePrimarySnapshotId(match, ctx.snapshots);
    if (!snapId) {
      continue;
    }
    let entry = byLoadout.get(snapId);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        kind: 'loadout',
        id: snapId,
        name: ctx.snapshots[snapId]?.name?.trim() || '',
        sortName: ctx.snapshots[snapId]?.name?.trim() || '',
      };
      byLoadout.set(snapId, entry);
    }
    addMatchToAccumulator(entry, match);
  }

  return byLoadout;
}

function hasKnownDifferentSlotWeapon(
  match: IndexedMatch,
  slot: RecommendationWeaponSlot,
  weaponHash: string,
  weaponType: string,
): boolean {
  if (!weaponHash && !weaponType) {
    return false;
  }
  return match.weapons.some((item) => {
    if (item.slot !== slot) {
      return false;
    }
    if (weaponHash) {
      return item.itemHash !== weaponHash;
    }
    return (
      Boolean(item.itemTypeDisplayName) &&
      item.itemTypeDisplayName !== weaponType
    );
  });
}

function hasKnownDifferentGear(
  match: IndexedMatch,
  scope: GearScope,
  snapshots: EvaluationContext['snapshots'],
): boolean {
  const kinetic = scope.kinetic?.trim() ?? '';
  const kineticType = scope.kineticType?.trim() ?? '';
  const energy = scope.energy?.trim() ?? '';
  const energyType = scope.energyType?.trim() ?? '';
  const power = scope.power?.trim() ?? '';
  const powerType = scope.powerType?.trim() ?? '';

  if (
    hasKnownDifferentSlotWeapon(match, 'kinetic', kinetic, kineticType) ||
    hasKnownDifferentSlotWeapon(match, 'energy', energy, energyType) ||
    hasKnownDifferentSlotWeapon(match, 'power', power, powerType)
  ) {
    return true;
  }

  const exoticArmor = scope.exoticArmor?.trim() ?? '';
  if (
    exoticArmor &&
    match.exoticArmor &&
    match.exoticArmor.itemHash !== exoticArmor
  ) {
    return true;
  }

  const weaponRoll = scope.weaponRoll?.trim() ?? '';
  const traitPerkKey = scope.traitPerk
    ? normalizeTraitPerkNameKey(scope.traitPerk)
    : '';
  if (weaponRoll || traitPerkKey) {
    const scopedWeapons = getWeaponsInPerkScope(match.weapons, scope);
    const hasAttributedWeapons = scopedWeapons.some(
      (item) => item.traitPerks.length > 0,
    );
    if (hasAttributedWeapons) {
      if (
        weaponRoll &&
        !scopedWeapons.some((item) => item.rollKey === weaponRoll)
      ) {
        return true;
      }
      if (
        traitPerkKey &&
        !scopedWeapons.some((item) =>
          item.traitPerkNameKeys.includes(traitPerkKey),
        )
      ) {
        return true;
      }
    }
  }

  const snapshotId = scope.snapshotId?.trim() ?? '';
  if (snapshotId) {
    const matchSnapId = resolveEffectiveSnapshotId(match, snapshots);
    if (matchSnapId && matchSnapId !== snapshotId) {
      return true;
    }
  }

  return false;
}

function resolvePrimarySlot(
  hasKinetic: boolean,
  hasEnergy: boolean,
): RecommendationWeaponSlot {
  if (hasKinetic) return 'kinetic';
  if (hasEnergy) return 'energy';
  return 'power';
}

function findBestMapPivot(
  ctx: EvaluationContext,
  alternativeMatches: readonly IndexedMatch[],
  gearStats: PerformanceSummary,
  scope: GearScope,
): MapFitPivotSuggestion | undefined {
  const { minMapPivotGames, pivotKdTolerance, pivotWinPctTolerance } =
    ctx.thresholds;
  const hasKinetic = Boolean(
    scope.kinetic?.trim() || scope.kineticType?.trim(),
  );
  const hasEnergy = Boolean(scope.energy?.trim() || scope.energyType?.trim());
  const hasPower = Boolean(scope.power?.trim() || scope.powerType?.trim());
  const exoticArmor = scope.exoticArmor?.trim() ?? '';
  const hasExotic = Boolean(exoticArmor);

  const pick = (acc: Iterable<PivotAccumulator>) =>
    pickBestPivotCandidate(ctx, acc, gearStats, minMapPivotGames, {
      pivotKdTolerance,
      pivotWinPctTolerance,
    });

  const singleWeaponSlot = (): RecommendationWeaponSlot | undefined => {
    if (hasKinetic && !hasEnergy && !hasPower && !hasExotic) return 'kinetic';
    if (hasEnergy && !hasKinetic && !hasPower && !hasExotic) return 'energy';
    if (hasPower && !hasKinetic && !hasEnergy && !hasExotic) return 'power';
    return undefined;
  };

  const singleSlot = singleWeaponSlot();
  if (singleSlot) {
    const { byWeapon, byType } = collectSlotWeaponPivots(
      alternativeMatches,
      singleSlot,
      scope,
    );
    return (
      pick(byWeapon.values()) ??
      pick(byType.values()) ??
      pick(collectLoadoutPivots(ctx, alternativeMatches).values())
    );
  }

  if (hasExotic && !hasKinetic && !hasEnergy && !hasPower) {
    return (
      pick(
        collectExoticArmorPivots(alternativeMatches, exoticArmor).values(),
      ) ?? pick(collectLoadoutPivots(ctx, alternativeMatches).values())
    );
  }

  const loadoutPivot = pick(
    collectLoadoutPivots(ctx, alternativeMatches).values(),
  );
  if (loadoutPivot) {
    return loadoutPivot;
  }

  const primarySlot = resolvePrimarySlot(hasKinetic, hasEnergy);
  const { byWeapon } = collectSlotWeaponPivots(
    alternativeMatches,
    primarySlot,
    scope,
  );
  const weaponPivot = pick(byWeapon.values());
  if (weaponPivot) {
    return weaponPivot;
  }
  if (!hasExotic) {
    return undefined;
  }
  return pick(
    collectExoticArmorPivots(alternativeMatches, exoticArmor).values(),
  );
}

export function evaluateMapFit(
  ctx: EvaluationContext,
  scope: GearScope,
): EvaluationOutcome<GearMapFitInsight, MapFitGap> {
  if (
    !hasActiveGearFacet(scope) ||
    getFrameFiltersFromScope(scope).length > 0
  ) {
    return { status: 'not_applicable' };
  }

  const baselineMatches = selectBaselineMatches(ctx, scope);
  const scopedMatches = selectScopedMatches(ctx, scope);
  if (scopedMatches.length === 0) {
    return { status: 'not_applicable' };
  }

  const {
    minMapFitGearGames,
    minMapFitBaselineOtherGames,
    maxMapFitInsights,
    mapUnderperformKdDelta,
    mapUnderperformWinPctDelta,
  } = ctx.thresholds;

  const matchedIds = new Set(scopedMatches.map((match) => match.activityId));
  const baselineByMap = new Map<string, IndexedMatch[]>();

  for (const match of baselineMatches) {
    if (!match.location) {
      continue;
    }
    const existing = baselineByMap.get(match.location);
    if (existing) {
      existing.push(match);
    } else {
      baselineByMap.set(match.location, [match]);
    }
  }

  const issues: MapFitIssue[] = [];
  let eligibleMapsCount = 0;

  for (const [location, mapBaselineMatches] of baselineByMap.entries()) {
    const gearMatches: IndexedMatch[] = [];
    const attributedAlternativeMatches: IndexedMatch[] = [];

    for (const match of mapBaselineMatches) {
      if (matchedIds.has(match.activityId)) {
        gearMatches.push(match);
      } else if (hasKnownDifferentGear(match, scope, ctx.snapshots)) {
        attributedAlternativeMatches.push(match);
      }
    }

    if (
      gearMatches.length < minMapFitGearGames ||
      attributedAlternativeMatches.length < minMapFitBaselineOtherGames
    ) {
      continue;
    }

    eligibleMapsCount += 1;

    const gearStats = summarizeMatches(gearMatches);
    const baselineStats = summarizeMatches(mapBaselineMatches);
    const kdDelta = roundTwoDecimals(gearStats.kd - baselineStats.kd);
    const winPctDelta = gearStats.winPct - baselineStats.winPct;

    if (
      !isMapUnderperforming(
        kdDelta,
        winPctDelta,
        {
          mapUnderperformKdDelta,
          mapUnderperformWinPctDelta,
        },
        gearStats.losses === 0,
      )
    ) {
      continue;
    }

    issues.push({
      location,
      gearGames: gearStats.games,
      gearWins: gearStats.wins,
      gearLosses: gearStats.losses,
      gearWinPct: gearStats.winPct,
      gearKd: gearStats.kd,
      baselineGames: baselineStats.games,
      baselineWinPct: baselineStats.winPct,
      baselineKd: baselineStats.kd,
      kdDelta,
      winPctDelta,
      pivot: findBestMapPivot(
        ctx,
        attributedAlternativeMatches,
        gearStats,
        scope,
      ),
    });
  }

  if (eligibleMapsCount === 0) {
    return {
      status: 'insufficient_sample',
      gap: {
        code: 'no_eligible_maps',
        minGearGamesRequired: minMapFitGearGames,
        minOtherGamesRequired: minMapFitBaselineOtherGames,
      },
    };
  }

  if (issues.length === 0) {
    return { status: 'no_finding', evaluatedGames: eligibleMapsCount };
  }

  issues.sort((a, b) => {
    if (a.kdDelta !== b.kdDelta) return a.kdDelta - b.kdDelta;
    if (a.winPctDelta !== b.winPctDelta) return a.winPctDelta - b.winPctDelta;
    if (b.gearGames !== a.gearGames) return b.gearGames - a.gearGames;
    return a.location.localeCompare(b.location);
  });

  return {
    status: 'ready',
    insight: {
      maps: issues.slice(0, maxMapFitInsights),
    },
  };
}
