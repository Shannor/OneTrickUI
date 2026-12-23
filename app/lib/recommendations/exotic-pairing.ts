import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import { getFrameFiltersFromScope, hasAnyWeaponScope } from './attribution';
import { selectScopedMatches } from './context';
import {
  addMatchToAccumulator,
  compareByWinPctThenKd,
  createAccumulator,
  poolAccumulators,
  roundTwoDecimals,
  summarizeAccumulator,
} from './stats';
import type {
  EvaluationContext,
  EvaluationOutcome,
  GearScope,
  PerformanceAccumulator,
} from './types';

export interface ExoticPairingCandidate {
  readonly itemHash: string;
  readonly name: string;
  readonly icon?: string;
  readonly itemTypeDisplayName?: string;
  readonly tierType: number;
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winPct: number;
  readonly kd: number;
}

export interface ExoticArmorPairingInsight {
  readonly qualifyingCount: number;
  readonly top: ExoticPairingCandidate;
  readonly alternatives: readonly ExoticPairingCandidate[];
  readonly winPctDelta: number;
  readonly kdDelta: number;
}

export type ExoticPairingGapCode =
  | 'no_candidates'
  | 'single_candidate'
  | 'single_qualifying_candidate'
  | 'insufficient_samples';

export interface ExoticPairingGap {
  readonly code: ExoticPairingGapCode;
  readonly candidateCount: number;
  readonly qualifyingCount: number;
  readonly topGames: number;
  readonly secondGames: number;
  readonly minGamesRequired: number;
  readonly minCandidatesRequired: number;
}

interface ExoticAccumulator extends PerformanceAccumulator {
  itemHash: string;
  name: string;
  sortName: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
}

function resolveGapCode(
  candidateCount: number,
  qualifyingCount: number,
  minCandidates: number,
): ExoticPairingGapCode {
  if (candidateCount === 0) return 'no_candidates';
  if (candidateCount < minCandidates) return 'single_candidate';
  if (qualifyingCount === 1) return 'single_qualifying_candidate';
  return 'insufficient_samples';
}

export function evaluateExoticPairing(
  ctx: EvaluationContext,
  scope: GearScope,
): EvaluationOutcome<ExoticArmorPairingInsight, ExoticPairingGap> {
  if (scope.exoticArmor?.trim()) {
    return { status: 'not_applicable' };
  }

  const hasWeaponOrFrameScope =
    hasAnyWeaponScope(scope) || getFrameFiltersFromScope(scope).length > 0;
  if (!hasWeaponOrFrameScope) {
    return { status: 'not_applicable' };
  }

  const scopedMatches = selectScopedMatches(ctx, scope);
  if (scopedMatches.length === 0) {
    return { status: 'not_applicable' };
  }

  const {
    minExoticPairingGames,
    minExoticPairingCandidates,
    maxComparisonAlternatives,
  } = ctx.thresholds;
  const byExotic = new Map<string, ExoticAccumulator>();

  for (const match of scopedMatches) {
    const exotic = match.exoticArmor;
    if (!exotic) {
      continue;
    }

    let entry = byExotic.get(exotic.itemHash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        itemHash: exotic.itemHash,
        name: exotic.name,
        sortName: exotic.name,
        icon: exotic.icon,
        itemTypeDisplayName: exotic.itemTypeDisplayName,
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
    if (!entry.itemTypeDisplayName && exotic.itemTypeDisplayName) {
      entry.itemTypeDisplayName = exotic.itemTypeDisplayName;
    }
  }

  const allEntries = [...byExotic.values()];
  const qualifying = allEntries.filter(
    (entry) => entry.games >= minExoticPairingGames,
  );

  if (qualifying.length < minExoticPairingCandidates) {
    const sortedCounts = allEntries
      .map((entry) => entry.games)
      .sort((a, b) => b - a);
    return {
      status: 'insufficient_sample',
      gap: {
        code: resolveGapCode(
          allEntries.length,
          qualifying.length,
          minExoticPairingCandidates,
        ),
        candidateCount: allEntries.length,
        qualifyingCount: qualifying.length,
        topGames: sortedCounts[0] ?? 0,
        secondGames: sortedCounts[1] ?? 0,
        minGamesRequired: minExoticPairingGames,
        minCandidatesRequired: minExoticPairingCandidates,
      },
    };
  }

  const exoticNameFallback = ctx.sortFallbacks?.exoticArmor ?? '';
  const ranked = qualifying
    .map((entry) => {
      const summary = summarizeAccumulator(entry);
      const candidate: ExoticPairingCandidate = {
        itemHash: entry.itemHash,
        name: entry.name,
        icon: entry.icon,
        itemTypeDisplayName: entry.itemTypeDisplayName,
        tierType: entry.tierType,
        games: summary.games,
        wins: summary.wins,
        losses: summary.losses,
        winPct: summary.winPct,
        kd: summary.kd,
      };
      return { candidate, raw: entry };
    })
    .sort((a, b) =>
      compareByWinPctThenKd(
        { ...a.candidate, name: a.raw.sortName || exoticNameFallback },
        { ...b.candidate, name: b.raw.sortName || exoticNameFallback },
      ),
    );

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const alternativesSummary = poolAccumulators(
    restEntries.map((item) => item.raw),
  );

  return {
    status: 'ready',
    insight: {
      qualifyingCount: ranked.length,
      top: topEntry.candidate,
      alternatives: restEntries
        .slice(0, maxComparisonAlternatives)
        .map((item) => item.candidate),
      winPctDelta: topEntry.candidate.winPct - alternativesSummary.winPct,
      kdDelta: roundTwoDecimals(topEntry.candidate.kd - alternativesSummary.kd),
    },
  };
}
