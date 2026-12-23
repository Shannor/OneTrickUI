import { calculatePercentage } from '~/calculations/precision';

import {
  getFrameFiltersFromScope,
  resolveEffectiveSnapshotId,
} from './attribution';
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
  AnchorWeaponSlot,
  EvaluationContext,
  EvaluationOutcome,
  GearScope,
  IndexedMatch,
  PerformanceAccumulator,
  RecommendationWeaponSlot,
} from './types';

export interface WeaponPairingCandidate {
  readonly itemHash: string;
  readonly name: string;
  readonly icon?: string;
  readonly itemTypeDisplayName?: string;
  readonly tierType: number;
  readonly slot: AnchorWeaponSlot;
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winPct: number;
  readonly kd: number;
  readonly anchorKillSharePct: number | null;
  readonly partnerKillSharePct: number | null;
}

export interface CompanionPairingAnchor {
  readonly slot: AnchorWeaponSlot;
  readonly weaponHash?: string;
  readonly weaponType?: string;
}

export interface CompanionWeaponPairingInsight {
  readonly anchor: CompanionPairingAnchor;
  readonly partnerSlot: AnchorWeaponSlot;
  readonly qualifyingCount: number;
  readonly loadoutCount: number;
  readonly top: WeaponPairingCandidate;
  readonly alternatives: readonly WeaponPairingCandidate[];
  readonly winPctDelta: number;
  readonly kdDelta: number;
}

export type CompanionPairingGapCode =
  | 'no_candidates'
  | 'single_candidate'
  | 'single_qualifying_candidate'
  | 'insufficient_samples';

export interface CompanionPairingGap {
  readonly code: CompanionPairingGapCode;
  readonly partnerSlot: AnchorWeaponSlot;
  readonly totalMatches: number;
  readonly candidateCount: number;
  readonly qualifyingCount: number;
  readonly topGames: number;
  readonly secondGames: number;
  readonly minGamesRequired: number;
  readonly minCandidatesRequired: number;
}

interface PairingAnchor {
  readonly anchorSlot: AnchorWeaponSlot;
  readonly partnerSlot: AnchorWeaponSlot;
  readonly anchorWeaponHash?: string;
  readonly anchorWeaponType?: string;
}

interface PairingAccumulator extends PerformanceAccumulator {
  itemHash: string;
  name: string;
  sortName: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot: AnchorWeaponSlot;
  anchorKills: number;
  partnerKills: number;
  hasWeaponKillTelemetry: boolean;
  snapshotIds: Set<string>;
}

function resolvePairingAnchor(scope: GearScope): PairingAnchor | undefined {
  const kinetic = scope.kinetic?.trim() ?? '';
  const energy = scope.energy?.trim() ?? '';
  const kineticType = scope.kineticType?.trim() ?? '';
  const energyType = scope.energyType?.trim() ?? '';

  if (kinetic && energy) {
    return undefined;
  }
  if (kinetic) {
    return {
      anchorSlot: 'kinetic',
      partnerSlot: 'energy',
      anchorWeaponHash: kinetic,
    };
  }
  if (energy) {
    return {
      anchorSlot: 'energy',
      partnerSlot: 'kinetic',
      anchorWeaponHash: energy,
    };
  }
  if (kineticType) {
    return {
      anchorSlot: 'kinetic',
      partnerSlot: 'energy',
      anchorWeaponType: kineticType,
    };
  }
  if (energyType) {
    return {
      anchorSlot: 'energy',
      partnerSlot: 'kinetic',
      anchorWeaponType: energyType,
    };
  }
  return undefined;
}

function computeAnchorWeaponKills(
  match: IndexedMatch,
  anchor: PairingAnchor,
): number {
  if (anchor.anchorWeaponHash) {
    return match.weaponKills[anchor.anchorWeaponHash] ?? 0;
  }
  if (!anchor.anchorWeaponType) {
    return 0;
  }
  let total = 0;
  for (const weapon of match.weapons) {
    if (
      weapon.slot === anchor.anchorSlot &&
      weapon.itemTypeDisplayName === anchor.anchorWeaponType
    ) {
      total += match.weaponKills[weapon.itemHash] ?? 0;
    }
  }
  return total;
}

function resolveGapCode(
  candidateCount: number,
  qualifyingCount: number,
  minCandidates: number,
): CompanionPairingGapCode {
  if (candidateCount === 0) return 'no_candidates';
  if (candidateCount < minCandidates) return 'single_candidate';
  if (qualifyingCount === 1) return 'single_qualifying_candidate';
  return 'insufficient_samples';
}

export function resolveWeaponNameFromContext(
  ctx: EvaluationContext,
  itemHash: string,
): string {
  const fromDictionary = ctx.weapons[itemHash]?.name?.trim();
  if (fromDictionary) {
    return fromDictionary;
  }
  for (const snap of Object.values(ctx.snapshots)) {
    const slots: readonly RecommendationWeaponSlot[] = [
      'kinetic',
      'energy',
      'power',
    ];
    for (const slot of slots) {
      const candidate = snap[slot];
      if (candidate && String(candidate.itemHash) === itemHash) {
        const trimmed = candidate.name?.trim();
        if (trimmed) {
          return trimmed;
        }
      }
    }
  }
  return '';
}

export function evaluateCompanionPairing(
  ctx: EvaluationContext,
  scope: GearScope,
): EvaluationOutcome<CompanionWeaponPairingInsight, CompanionPairingGap> {
  if (getFrameFiltersFromScope(scope).length > 0) {
    return { status: 'not_applicable' };
  }

  const anchor = resolvePairingAnchor(scope);
  if (!anchor) {
    return { status: 'not_applicable' };
  }

  const scopedMatches = selectScopedMatches(ctx, scope);
  if (scopedMatches.length === 0) {
    return { status: 'not_applicable' };
  }

  const { minPairingGames, minPairingCandidates, maxComparisonAlternatives } =
    ctx.thresholds;
  const byPartner = new Map<string, PairingAccumulator>();

  for (const match of scopedMatches) {
    const partnerCandidates = match.weapons.filter(
      (item) => item.slot === anchor.partnerSlot,
    );
    if (partnerCandidates.length !== 1) {
      continue;
    }
    const partner = partnerCandidates[0];
    const anchorKillsInMatch = computeAnchorWeaponKills(match, anchor);
    const partnerKillsInMatch = match.weaponKills[partner.itemHash] ?? 0;
    const validSnapId = resolveEffectiveSnapshotId(match, ctx.snapshots);

    let entry = byPartner.get(partner.itemHash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        itemHash: partner.itemHash,
        name: partner.name,
        sortName: partner.name,
        icon: partner.icon,
        itemTypeDisplayName: partner.itemTypeDisplayName,
        tierType: partner.tierType,
        slot: anchor.partnerSlot,
        anchorKills: 0,
        partnerKills: 0,
        hasWeaponKillTelemetry: false,
        snapshotIds: new Set<string>(),
      };
      byPartner.set(partner.itemHash, entry);
    }

    addMatchToAccumulator(entry, match);
    entry.anchorKills += anchorKillsInMatch;
    entry.partnerKills += partnerKillsInMatch;
    if (
      match.hasWeaponKillTelemetry ||
      anchorKillsInMatch > 0 ||
      partnerKillsInMatch > 0
    ) {
      entry.hasWeaponKillTelemetry = true;
    }
    if (!entry.name && partner.name) {
      entry.name = partner.name;
    }
    if (!entry.icon && partner.icon) {
      entry.icon = partner.icon;
    }
    if (!entry.itemTypeDisplayName && partner.itemTypeDisplayName) {
      entry.itemTypeDisplayName = partner.itemTypeDisplayName;
    }
    if (entry.tierType === 0 && partner.tierType > 0) {
      entry.tierType = partner.tierType;
    }
    if (validSnapId) {
      entry.snapshotIds.add(validSnapId);
    }
  }

  const allEntries = [...byPartner.values()];
  const qualifying = allEntries.filter(
    (entry) => entry.games >= minPairingGames,
  );

  if (qualifying.length < minPairingCandidates) {
    const sortedCounts = allEntries
      .map((entry) => entry.games)
      .sort((a, b) => b - a);
    return {
      status: 'insufficient_sample',
      gap: {
        code: resolveGapCode(
          allEntries.length,
          qualifying.length,
          minPairingCandidates,
        ),
        partnerSlot: anchor.partnerSlot,
        totalMatches: scopedMatches.length,
        candidateCount: allEntries.length,
        qualifyingCount: qualifying.length,
        topGames: sortedCounts[0] ?? 0,
        secondGames: sortedCounts[1] ?? 0,
        minGamesRequired: minPairingGames,
        minCandidatesRequired: minPairingCandidates,
      },
    };
  }

  const weaponNameFallback = ctx.sortFallbacks?.weapon ?? '';
  const ranked = qualifying
    .map((entry) => {
      const summary = summarizeAccumulator(entry);
      const hasKillShare =
        entry.kills > 0 &&
        (ctx.hasWeaponTelemetry || entry.hasWeaponKillTelemetry);
      const candidate: WeaponPairingCandidate = {
        itemHash: entry.itemHash,
        name: entry.name,
        icon: entry.icon,
        itemTypeDisplayName: entry.itemTypeDisplayName,
        tierType: entry.tierType,
        slot: entry.slot,
        games: summary.games,
        wins: summary.wins,
        losses: summary.losses,
        winPct: summary.winPct,
        kd: summary.kd,
        anchorKillSharePct: hasKillShare
          ? Math.round(calculatePercentage(entry.anchorKills, entry.kills))
          : null,
        partnerKillSharePct: hasKillShare
          ? Math.round(calculatePercentage(entry.partnerKills, entry.kills))
          : null,
      };
      return { candidate, raw: entry };
    })
    .sort((a, b) =>
      compareByWinPctThenKd(
        {
          ...a.candidate,
          name: a.raw.sortName || weaponNameFallback,
        },
        {
          ...b.candidate,
          name: b.raw.sortName || weaponNameFallback,
        },
      ),
    );

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const alternativesSummary = poolAccumulators(
    restEntries.map((item) => item.raw),
  );

  const allLoadoutIds = new Set<string>();
  for (const item of ranked) {
    for (const snapId of item.raw.snapshotIds) {
      allLoadoutIds.add(snapId);
    }
  }

  return {
    status: 'ready',
    insight: {
      anchor: {
        slot: anchor.anchorSlot,
        weaponHash: anchor.anchorWeaponHash,
        weaponType: anchor.anchorWeaponType,
      },
      partnerSlot: anchor.partnerSlot,
      qualifyingCount: ranked.length,
      loadoutCount: allLoadoutIds.size,
      top: topEntry.candidate,
      alternatives: restEntries
        .slice(0, maxComparisonAlternatives)
        .map((item) => item.candidate),
      winPctDelta: topEntry.candidate.winPct - alternativesSummary.winPct,
      kdDelta: roundTwoDecimals(topEntry.candidate.kd - alternativesSummary.kd),
    },
  };
}
