import type { GameMode } from '~/api';

import {
  buildTraitPerkNameSignature,
  normalizeTraitPerkNameKey,
} from './attribution';
import { selectScopedMatches } from './context';
import {
  addKillSample,
  compareByWinPctKdGamesKey,
  computeNullableDelta,
  createKillAccumulator,
  orderModesForBucket,
  poolKillAccumulators,
  roundTwoDecimals,
  summarizeKillStats,
} from './stats';
import type {
  EvaluationContext,
  EvaluationOutcome,
  GearScope,
  IndexedMatch,
  ModeBucket,
  NormalizedTraitPerk,
  RecommendationWeaponSlot,
  WeaponKillAccumulator,
} from './types';

export interface RollPerformanceStats {
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winPct: number;
  readonly kd: number;
  readonly weaponKills: number;
  readonly precisionKills: number;
  readonly critKillPct: number | null;
  readonly meetsMinSample: boolean;
  readonly modes: readonly GameMode[];
}

export interface WeaponRollCandidate {
  readonly rollKey: string;
  readonly instanceId?: string;
  readonly copyIndex?: number;
  readonly traitPerks: readonly NormalizedTraitPerk[];
  readonly differentiatingPerks: readonly NormalizedTraitPerk[];
  readonly overall: RollPerformanceStats;
  readonly threeVsThree: RollPerformanceStats;
  readonly sixVsSix: RollPerformanceStats;
}

export interface RollModeWinner {
  readonly mode: ModeBucket;
  readonly modes: readonly GameMode[];
  readonly rollKey: string;
  readonly candidate: WeaponRollCandidate;
  readonly qualifyingCount: number;
  readonly winPctDelta: number;
  readonly kdDelta: number;
  readonly critKillPctDelta: number | null;
}

export interface WeaponRollComparisonInsight {
  readonly weaponHash: string;
  readonly weaponName: string;
  readonly weaponIcon?: string;
  readonly weaponTypeDisplayName?: string;
  readonly weaponTierType: number;
  readonly slot: RecommendationWeaponSlot;
  readonly totalAttributedMatches: number;
  readonly unattributedMatches: number;
  readonly qualifyingCount: number;
  readonly sharedTraitPerks: readonly NormalizedTraitPerk[];
  readonly top: WeaponRollCandidate;
  readonly alternatives: readonly WeaponRollCandidate[];
  readonly winPctDelta: number;
  readonly kdDelta: number;
  readonly critKillPctDelta: number | null;
  readonly threeVsThreeModes: readonly GameMode[];
  readonly sixVsSixModes: readonly GameMode[];
  readonly threeVsThreeWinner?: RollModeWinner;
  readonly sixVsSixWinner?: RollModeWinner;
  readonly hasModeSplitDivergence: boolean;
}

export type WeaponRollComparisonGapCode =
  | 'no_trait_telemetry'
  | 'single_roll_recorded'
  | 'single_qualifying_roll'
  | 'insufficient_roll_samples';

export interface WeaponRollComparisonGap {
  readonly code: WeaponRollComparisonGapCode;
  readonly weaponHash: string;
  readonly weaponName: string;
  readonly slot: RecommendationWeaponSlot;
  readonly totalMatches: number;
  readonly attributedMatches: number;
  readonly unattributedMatches: number;
  readonly distinctRollCount: number;
  readonly qualifyingCount: number;
  readonly topRollGames: number;
  readonly secondRollGames: number;
  readonly minGamesRequired: number;
  readonly minRollsRequired: number;
}

export type WeaponRollComparisonEvaluation = EvaluationOutcome<
  WeaponRollComparisonInsight,
  WeaponRollComparisonGap
>;

export interface AnchorWeaponTarget {
  readonly slot: RecommendationWeaponSlot;
  readonly weaponHash: string;
}

interface RollGroupAccumulator {
  rollKey: string;
  perkNameSignature: string;
  instanceId?: string;
  traitPerks: readonly NormalizedTraitPerk[];
  overall: WeaponKillAccumulator;
  threeVsThree: WeaponKillAccumulator;
  sixVsSix: WeaponKillAccumulator;
}

function toRollStats(
  acc: WeaponKillAccumulator,
  minGames: number,
  bucket?: ModeBucket,
): RollPerformanceStats {
  const summary = summarizeKillStats(acc, bucket);
  return {
    games: summary.games,
    wins: summary.wins,
    losses: summary.losses,
    winPct: summary.winPct,
    kd: summary.kd,
    weaponKills: summary.weaponKills,
    precisionKills: summary.precisionKills,
    critKillPct: summary.critKillPct,
    meetsMinSample: summary.games >= minGames,
    modes: summary.modes,
  };
}

function collectBucketModes(
  groups: readonly RollGroupAccumulator[],
  bucket: ModeBucket,
): GameMode[] {
  const seen = new Set<GameMode>();
  for (const group of groups) {
    const source =
      bucket === 'threeVsThree'
        ? group.threeVsThree.modes
        : group.sixVsSix.modes;
    for (const mode of source) {
      seen.add(mode);
    }
  }
  return orderModesForBucket(seen, bucket);
}

function computeSharedPerkNameKeys(
  groups: readonly RollGroupAccumulator[],
): Set<string> {
  if (groups.length < 2) {
    return new Set();
  }
  const shared = new Set(
    groups[0].traitPerks
      .map((perk) => normalizeTraitPerkNameKey(perk.name))
      .filter(Boolean),
  );
  for (let index = 1; index < groups.length; index += 1) {
    const currentNames = new Set(
      groups[index].traitPerks.map((perk) =>
        normalizeTraitPerkNameKey(perk.name),
      ),
    );
    for (const nameKey of shared) {
      if (!currentNames.has(nameKey)) {
        shared.delete(nameKey);
      }
    }
  }
  return shared;
}

function computeCopyIndexByRollKey(
  groups: readonly RollGroupAccumulator[],
): Map<string, number> {
  const bySignature = new Map<string, RollGroupAccumulator[]>();
  for (const group of groups) {
    const existing = bySignature.get(group.perkNameSignature);
    if (existing) {
      existing.push(group);
    } else {
      bySignature.set(group.perkNameSignature, [group]);
    }
  }

  const copyIndexByRollKey = new Map<string, number>();
  for (const siblings of bySignature.values()) {
    if (siblings.length < 2) {
      continue;
    }
    const sorted = [...siblings].sort((a, b) =>
      a.rollKey.localeCompare(b.rollKey),
    );
    sorted.forEach((group, idx) => {
      copyIndexByRollKey.set(group.rollKey, idx + 1);
    });
  }
  return copyIndexByRollKey;
}

function compareRankedEntries(
  a: { readonly stats: RollPerformanceStats; readonly rollKey: string },
  b: { readonly stats: RollPerformanceStats; readonly rollKey: string },
): number {
  return compareByWinPctKdGamesKey(
    {
      winPct: a.stats.winPct,
      kd: a.stats.kd,
      games: a.stats.games,
      key: a.rollKey,
    },
    {
      winPct: b.stats.winPct,
      kd: b.stats.kd,
      games: b.stats.games,
      key: b.rollKey,
    },
  );
}

function evaluateModeWinner(
  mode: ModeBucket,
  qualifyingGroups: readonly RollGroupAccumulator[],
  candidateByRollKey: ReadonlyMap<string, WeaponRollCandidate>,
  minModeSplitGames: number,
  minRollCandidates: number,
): RollModeWinner | undefined {
  const modeEntries = qualifyingGroups
    .map((group) => {
      const raw = mode === 'threeVsThree' ? group.threeVsThree : group.sixVsSix;
      return {
        rollKey: group.rollKey,
        raw,
        stats: toRollStats(raw, minModeSplitGames, mode),
      };
    })
    .filter((entry) => entry.stats.meetsMinSample);

  if (modeEntries.length < minRollCandidates) {
    return undefined;
  }

  modeEntries.sort(compareRankedEntries);

  const winner = modeEntries[0];
  const winnerCandidate = candidateByRollKey.get(winner.rollKey);
  if (!winnerCandidate) {
    return undefined;
  }
  const restSummary = poolKillAccumulators(
    modeEntries.slice(1).map((entry) => entry.raw),
    mode,
  );
  const modesPresent = new Set<GameMode>();
  for (const entry of modeEntries) {
    for (const m of entry.raw.modes) {
      modesPresent.add(m);
    }
  }

  return {
    mode,
    modes: orderModesForBucket(modesPresent, mode),
    rollKey: winner.rollKey,
    candidate: winnerCandidate,
    qualifyingCount: modeEntries.length,
    winPctDelta: winner.stats.winPct - restSummary.winPct,
    kdDelta: roundTwoDecimals(winner.stats.kd - restSummary.kd),
    critKillPctDelta: computeNullableDelta(
      winner.stats.critKillPct,
      restSummary.critKillPct,
    ),
  };
}

function resolveAnchorWeaponMeta(
  ctx: EvaluationContext,
  weaponHash: string,
  slot: RecommendationWeaponSlot,
): {
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
} {
  const dict = ctx.weapons[weaponHash];
  let snapMatch = undefined;
  for (const snap of Object.values(ctx.snapshots)) {
    const candidate = snap[slot];
    if (candidate && String(candidate.itemHash) === weaponHash) {
      snapMatch = candidate;
      break;
    }
  }

  return {
    name: snapMatch?.name?.trim() || dict?.name?.trim() || '',
    icon: snapMatch?.icon || dict?.icon,
    itemTypeDisplayName:
      snapMatch?.itemTypeDisplayName?.trim() ||
      dict?.itemTypeDisplayName?.trim() ||
      undefined,
    tierType: snapMatch?.tierType || dict?.tierType || 0,
  };
}

function resolveGapCode(
  attributedMatches: number,
  distinctRollCount: number,
  qualifyingCount: number,
  minRollCandidates: number,
): WeaponRollComparisonGapCode {
  if (attributedMatches === 0) return 'no_trait_telemetry';
  if (distinctRollCount < minRollCandidates) return 'single_roll_recorded';
  if (qualifyingCount === 1) return 'single_qualifying_roll';
  return 'insufficient_roll_samples';
}

function getAnchorWeaponsFromScope(scope: GearScope): AnchorWeaponTarget[] {
  const targets: AnchorWeaponTarget[] = [];
  const kinetic = scope.kinetic?.trim();
  const energy = scope.energy?.trim();
  const power = scope.power?.trim();
  if (kinetic) targets.push({ slot: 'kinetic', weaponHash: kinetic });
  if (energy) targets.push({ slot: 'energy', weaponHash: energy });
  if (power) targets.push({ slot: 'power', weaponHash: power });
  return targets;
}

function evaluateSingleAnchorWeapon(
  ctx: EvaluationContext,
  matches: readonly IndexedMatch[],
  target: AnchorWeaponTarget,
): WeaponRollComparisonEvaluation {
  const { slot, weaponHash } = target;
  if (!weaponHash || weaponHash === '0') {
    return { status: 'not_applicable' };
  }

  const {
    minRollComparisonGames,
    minRollModeSplitGames,
    minRollCandidates,
    maxComparisonAlternatives,
  } = ctx.thresholds;

  const groupsByRollKey = new Map<string, RollGroupAccumulator>();
  let totalMatches = 0;
  let attributedMatches = 0;
  let unattributedMatches = 0;

  for (const match of matches) {
    const equippedWeapon = match.equippedWeapons?.find(
      (item) => item.slot === slot && item.itemHash === weaponHash,
    );
    const rawWeaponKills = match.weaponKills[weaponHash] ?? 0;

    if (!equippedWeapon && rawWeaponKills === 0) {
      continue;
    }

    totalMatches += 1;

    if (!equippedWeapon?.rollKey || equippedWeapon.traitPerks.length === 0) {
      unattributedMatches += 1;
      continue;
    }

    attributedMatches += 1;
    const rawPrecisionKills = match.weaponPrecisionKills[weaponHash] ?? 0;
    const rollKey = equippedWeapon.rollKey;

    let group = groupsByRollKey.get(rollKey);
    if (!group) {
      group = {
        rollKey,
        perkNameSignature: buildTraitPerkNameSignature(
          equippedWeapon.traitPerks,
        ),
        instanceId: equippedWeapon.instanceId,
        traitPerks: equippedWeapon.traitPerks,
        overall: createKillAccumulator(),
        threeVsThree: createKillAccumulator(),
        sixVsSix: createKillAccumulator(),
      };
      groupsByRollKey.set(rollKey, group);
    }

    addKillSample(group.overall, match, rawWeaponKills, rawPrecisionKills);
    if (match.modeBucket === 'threeVsThree') {
      addKillSample(
        group.threeVsThree,
        match,
        rawWeaponKills,
        rawPrecisionKills,
      );
    } else if (match.modeBucket === 'sixVsSix') {
      addKillSample(group.sixVsSix, match, rawWeaponKills, rawPrecisionKills);
    }
  }

  if (totalMatches === 0) {
    return { status: 'not_applicable' };
  }

  const weaponMeta = resolveAnchorWeaponMeta(ctx, weaponHash, slot);
  const allGroups = [...groupsByRollKey.values()];
  const qualifyingGroups = allGroups.filter(
    (group) => group.overall.games >= minRollComparisonGames,
  );

  if (qualifyingGroups.length < minRollCandidates) {
    const sortedCounts = allGroups
      .map((group) => group.overall.games)
      .sort((a, b) => b - a);
    return {
      status: 'insufficient_sample',
      gap: {
        code: resolveGapCode(
          attributedMatches,
          allGroups.length,
          qualifyingGroups.length,
          minRollCandidates,
        ),
        weaponHash,
        weaponName: weaponMeta.name,
        slot,
        totalMatches,
        attributedMatches,
        unattributedMatches,
        distinctRollCount: allGroups.length,
        qualifyingCount: qualifyingGroups.length,
        topRollGames: sortedCounts[0] ?? 0,
        secondRollGames: sortedCounts[1] ?? 0,
        minGamesRequired: minRollComparisonGames,
        minRollsRequired: minRollCandidates,
      },
    };
  }

  const sharedNameKeys = computeSharedPerkNameKeys(qualifyingGroups);
  const sharedTraitPerks = qualifyingGroups[0].traitPerks.filter((perk) =>
    sharedNameKeys.has(normalizeTraitPerkNameKey(perk.name)),
  );
  const copyIndexByRollKey = computeCopyIndexByRollKey(qualifyingGroups);

  const ranked = qualifyingGroups
    .map((group) => {
      const overall = toRollStats(group.overall, minRollComparisonGames);
      const threeVsThree = toRollStats(
        group.threeVsThree,
        minRollModeSplitGames,
        'threeVsThree',
      );
      const sixVsSix = toRollStats(
        group.sixVsSix,
        minRollModeSplitGames,
        'sixVsSix',
      );
      const candidate: WeaponRollCandidate = {
        rollKey: group.rollKey,
        instanceId: group.instanceId,
        copyIndex: copyIndexByRollKey.get(group.rollKey),
        traitPerks: group.traitPerks,
        differentiatingPerks: group.traitPerks.filter(
          (perk) => !sharedNameKeys.has(normalizeTraitPerkNameKey(perk.name)),
        ),
        overall,
        threeVsThree,
        sixVsSix,
      };
      return { candidate, group, stats: overall, rollKey: group.rollKey };
    })
    .sort(compareRankedEntries);

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const restSummary = poolKillAccumulators(
    restEntries.map((entry) => entry.group.overall),
  );

  const candidateByRollKey = new Map(
    ranked.map((entry) => [entry.rollKey, entry.candidate]),
  );
  const threeVsThreeModes = collectBucketModes(
    qualifyingGroups,
    'threeVsThree',
  );
  const sixVsSixModes = collectBucketModes(qualifyingGroups, 'sixVsSix');
  const threeVsThreeWinner = evaluateModeWinner(
    'threeVsThree',
    qualifyingGroups,
    candidateByRollKey,
    minRollModeSplitGames,
    minRollCandidates,
  );
  const sixVsSixWinner = evaluateModeWinner(
    'sixVsSix',
    qualifyingGroups,
    candidateByRollKey,
    minRollModeSplitGames,
    minRollCandidates,
  );
  const hasModeSplitDivergence = Boolean(
    threeVsThreeWinner &&
    sixVsSixWinner &&
    threeVsThreeWinner.rollKey !== sixVsSixWinner.rollKey,
  );

  return {
    status: 'ready',
    insight: {
      weaponHash,
      weaponName: weaponMeta.name,
      weaponIcon: weaponMeta.icon,
      weaponTypeDisplayName: weaponMeta.itemTypeDisplayName,
      weaponTierType: weaponMeta.tierType,
      slot,
      totalAttributedMatches: attributedMatches,
      unattributedMatches,
      qualifyingCount: ranked.length,
      sharedTraitPerks,
      top: topEntry.candidate,
      alternatives: restEntries
        .slice(0, maxComparisonAlternatives)
        .map((entry) => entry.candidate),
      winPctDelta: topEntry.candidate.overall.winPct - restSummary.winPct,
      kdDelta: roundTwoDecimals(topEntry.candidate.overall.kd - restSummary.kd),
      critKillPctDelta: computeNullableDelta(
        topEntry.candidate.overall.critKillPct,
        restSummary.critKillPct,
      ),
      threeVsThreeModes,
      sixVsSixModes,
      threeVsThreeWinner,
      sixVsSixWinner,
      hasModeSplitDivergence,
    },
  };
}

export function evaluateWeaponRollComparison(
  ctx: EvaluationContext,
  scope: GearScope,
  anchorWeapons: readonly AnchorWeaponTarget[] = getAnchorWeaponsFromScope(
    scope,
  ),
): WeaponRollComparisonEvaluation {
  if (anchorWeapons.length === 0) {
    return { status: 'not_applicable' };
  }

  const scopeWithoutRoll: GearScope = scope.weaponRoll
    ? { ...scope, weaponRoll: undefined }
    : scope;
  const matches = selectScopedMatches(ctx, scopeWithoutRoll);
  if (matches.length === 0) {
    return { status: 'not_applicable' };
  }

  let firstGap: WeaponRollComparisonEvaluation | undefined;
  for (const target of anchorWeapons) {
    const result = evaluateSingleAnchorWeapon(ctx, matches, target);
    if (result.status === 'ready') {
      return result;
    }
    if (result.status === 'insufficient_sample' && !firstGap) {
      firstGap = result;
    }
  }

  return firstGap ?? { status: 'not_applicable' };
}
