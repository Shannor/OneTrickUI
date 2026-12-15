import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { calculatePercentage, calculateRatio } from '~/calculations/precision';
import {
  type MetricsGearFilterSelection,
  type ResolvedWeaponSlot,
  type TelemetryWeaponSlot,
  hasActiveMetricsGearFilter,
  resolveMatchGearSnapshot,
  resolveMatchWeapons,
} from '~/lib/metrics-gear-filters';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

export const MIN_PAIRING_GAMES = 5;
export const MIN_PAIRING_CANDIDATES = 2;
export const MIN_EXOTIC_SYNERGY_GAMES = 5;
export const MIN_EXOTIC_SYNERGY_CANDIDATES = 2;
export const MAX_COMPARISON_ALTERNATIVES = 3;
export const MIN_MAP_FIT_GEAR_GAMES = 3;
export const MIN_MAP_FIT_BASELINE_OTHER_GAMES = 2;
export const MIN_MAP_PIVOT_GAMES = 2;
export const MAP_UNDERPERFORM_KD_DELTA = 0.2;
export const MAP_UNDERPERFORM_WIN_PCT_DELTA = 15;
export const MAX_MAP_FIT_INSIGHTS = 3;

const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
const FALLBACK_EXOTIC_ARMOR_NAME = 'Unknown Exotic Armor';
const FALLBACK_LOADOUT_NAME = 'Loadout';
const PIVOT_KD_TOLERANCE = 0.1;

export type AnchorWeaponSlot = 'kinetic' | 'energy';

export interface WeaponPairingCandidate {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot: AnchorWeaponSlot;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  kd: number;
  loadoutCount: number;
  anchorKillSharePct: number | null;
  partnerKillSharePct: number | null;
}

export interface CompanionWeaponPairingInsight {
  anchorLabel: string;
  anchorSlot: AnchorWeaponSlot;
  partnerSlot: AnchorWeaponSlot;
  qualifyingCount: number;
  loadoutCount: number;
  top: WeaponPairingCandidate;
  alternatives: WeaponPairingCandidate[];
  winPctDelta: number;
  kdDelta: number;
}

export interface ExoticSynergyCandidate {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  kd: number;
}

export interface ExoticArmorSynergyInsight {
  anchorLabel: string;
  qualifyingCount: number;
  top: ExoticSynergyCandidate;
  alternatives: ExoticSynergyCandidate[];
  winPctDelta: number;
  kdDelta: number;
}

export type MapFitPivotKind = 'weapon' | 'weaponType' | 'exoticArmor' | 'loadout';

export interface MapFitPivotSuggestion {
  kind: MapFitPivotKind;
  id: string;
  name: string;
  subtitle?: string;
  icon?: string;
  tierType?: number;
  slot?: TelemetryWeaponSlot;
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  kd: number;
  kdGain: number;
  winPctGain: number;
}

export interface MapFitIssue {
  location: string;
  gearGames: number;
  gearWins: number;
  gearLosses: number;
  gearWinPct: number;
  gearKd: number;
  baselineGames: number;
  baselineWinPct: number;
  baselineKd: number;
  kdDelta: number;
  winPctDelta: number;
  pivot?: MapFitPivotSuggestion;
}

export interface GearMapFitInsight {
  anchorLabel: string;
  maps: MapFitIssue[];
}

export interface AnchorInsightGapReason {
  kind: 'pairing' | 'exotic' | 'mapFit';
  label: string;
  detail: string;
}

export interface MetricsAnchorGearInsights {
  anchorLabel: string;
  matchCount: number;
  companionPairing?: CompanionWeaponPairingInsight;
  exoticSynergy?: ExoticArmorSynergyInsight;
  mapFit?: GearMapFitInsight;
  unmetReasons: AnchorInsightGapReason[];
}

export interface DeriveMetricsAnchorGearInsightsParams {
  scopedBaselineMatches: readonly TelemetryMatch[];
  scopedGearMatches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  filters: MetricsGearFilterSelection;
}

interface PerformanceAccumulator {
  games: number;
  wins: number;
  kills: number;
  deaths: number;
}

interface PerformanceSummary {
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  kd: number;
}

interface PairingAnchorContext {
  anchorSlot: AnchorWeaponSlot;
  partnerSlot: AnchorWeaponSlot;
  anchorLabel: string;
  anchorWeaponHash?: string;
  anchorWeaponType?: string;
}

interface PairingAccumulator extends PerformanceAccumulator {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot: AnchorWeaponSlot;
  anchorKills: number;
  partnerKills: number;
  killShareTotalKills: number;
  hasWeaponKillTelemetry: boolean;
  snapshotIds: Set<string>;
}

interface ExoticAccumulator extends PerformanceAccumulator {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
}

interface PivotAccumulator extends PerformanceAccumulator {
  kind: MapFitPivotKind;
  id: string;
  name: string;
  subtitle?: string;
  icon?: string;
  tierType?: number;
  slot?: TelemetryWeaponSlot;
}

function roundTwoDecimals(value: number): number {
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function createAccumulator(): PerformanceAccumulator {
  return { games: 0, wins: 0, kills: 0, deaths: 0 };
}

function addMatchToAccumulator(
  acc: PerformanceAccumulator,
  match: TelemetryMatch,
): void {
  acc.games += 1;
  acc.wins += match.won ? 1 : 0;
  acc.kills += match.kills;
  acc.deaths += match.deaths;
}

function summarizeAccumulator(acc: PerformanceAccumulator): PerformanceSummary {
  const losses = acc.games - acc.wins;
  const winPct =
    acc.games > 0 ? Math.round(calculatePercentage(acc.wins, acc.games)) : 0;
  const kd = acc.games > 0 ? calculateRatio(acc.kills, acc.deaths) : 0;
  return { games: acc.games, wins: acc.wins, losses, winPct, kd };
}

function summarizeMatchList(
  matches: readonly TelemetryMatch[],
): PerformanceSummary {
  const acc = createAccumulator();
  for (const match of matches) {
    addMatchToAccumulator(acc, match);
  }
  return summarizeAccumulator(acc);
}

function compareByWinPctThenKd(
  a: { winPct: number; kd: number; games: number; name: string },
  b: { winPct: number; kd: number; games: number; name: string },
): number {
  if (b.winPct !== a.winPct) return b.winPct - a.winPct;
  if (b.kd !== a.kd) return b.kd - a.kd;
  if (b.games !== a.games) return b.games - a.games;
  return a.name.localeCompare(b.name);
}

function compareByKdThenWinPct(
  a: { kd: number; winPct: number; games: number; name: string },
  b: { kd: number; winPct: number; games: number; name: string },
): number {
  if (b.kd !== a.kd) return b.kd - a.kd;
  if (b.winPct !== a.winPct) return b.winPct - a.winPct;
  if (b.games !== a.games) return b.games - a.games;
  return a.name.localeCompare(b.name);
}

function hasValidSnapshotId(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): string | undefined {
  if (
    match.snapshotConfidence === 'noMatch' ||
    match.snapshotConfidence === 'notFound'
  ) {
    return undefined;
  }
  if (match.snapshotId && snapshots[match.snapshotId]) {
    return match.snapshotId;
  }
  return undefined;
}

function resolveWeaponName(
  itemHash: string,
  weapons: Record<string, TelemetryWeaponSummary>,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): string {
  const fromDictionary = weapons[itemHash]?.name?.trim();
  if (fromDictionary) {
    return fromDictionary;
  }
  for (const snap of Object.values(snapshots)) {
    const candidates = [snap.kinetic, snap.energy, snap.power];
    for (const candidate of candidates) {
      if (candidate && String(candidate.itemHash) === itemHash) {
        const trimmed = candidate.name?.trim();
        if (trimmed) {
          return trimmed;
        }
      }
    }
  }
  return FALLBACK_WEAPON_NAME;
}

function resolveExoticArmorName(
  itemHash: string,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): string {
  for (const snap of Object.values(snapshots)) {
    const exotic = snap.exoticArmor;
    if (exotic && String(exotic.itemHash) === itemHash) {
      const trimmed = exotic.name?.trim();
      if (trimmed) {
        return trimmed;
      }
    }
  }
  return FALLBACK_EXOTIC_ARMOR_NAME;
}

export function resolveActiveAnchorLabel(
  filters: MetricsGearFilterSelection,
  weapons: Record<string, TelemetryWeaponSummary>,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): string {
  const parts: string[] = [];

  if (filters.kinetic) {
    parts.push(resolveWeaponName(filters.kinetic, weapons, snapshots));
  } else if (filters.kineticType) {
    parts.push(filters.kineticType);
  }

  if (filters.energy) {
    parts.push(resolveWeaponName(filters.energy, weapons, snapshots));
  } else if (filters.energyType) {
    parts.push(filters.energyType);
  }

  if (filters.power) {
    parts.push(resolveWeaponName(filters.power, weapons, snapshots));
  } else if (filters.powerType) {
    parts.push(filters.powerType);
  }

  if (filters.exoticArmor) {
    parts.push(resolveExoticArmorName(filters.exoticArmor, snapshots));
  }

  return parts.join(' + ');
}

function resolvePairingAnchorContext(
  filters: MetricsGearFilterSelection,
  weapons: Record<string, TelemetryWeaponSummary>,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): PairingAnchorContext | undefined {
  if (filters.kinetic && filters.energy) {
    return undefined;
  }

  if (filters.kinetic) {
    return {
      anchorSlot: 'kinetic',
      partnerSlot: 'energy',
      anchorLabel: resolveWeaponName(filters.kinetic, weapons, snapshots),
      anchorWeaponHash: filters.kinetic,
    };
  }

  if (filters.energy) {
    return {
      anchorSlot: 'energy',
      partnerSlot: 'kinetic',
      anchorLabel: resolveWeaponName(filters.energy, weapons, snapshots),
      anchorWeaponHash: filters.energy,
    };
  }

  if (filters.kineticType) {
    return {
      anchorSlot: 'kinetic',
      partnerSlot: 'energy',
      anchorLabel: filters.kineticType,
      anchorWeaponType: filters.kineticType,
    };
  }

  if (filters.energyType) {
    return {
      anchorSlot: 'energy',
      partnerSlot: 'kinetic',
      anchorLabel: filters.energyType,
      anchorWeaponType: filters.energyType,
    };
  }

  return undefined;
}

function computeAnchorWeaponKillsInMatch(
  match: TelemetryMatch,
  matchWeapons: readonly ResolvedWeaponSlot[],
  anchor: PairingAnchorContext,
): number {
  const weaponKills = match.weaponKills;
  if (!weaponKills) {
    return 0;
  }
  if (anchor.anchorWeaponHash) {
    return Math.max(0, weaponKills[anchor.anchorWeaponHash] ?? 0);
  }
  if (!anchor.anchorWeaponType) {
    return 0;
  }
  let total = 0;
  for (const weapon of matchWeapons) {
    if (
      weapon.slot === anchor.anchorSlot &&
      weapon.itemTypeDisplayName === anchor.anchorWeaponType
    ) {
      total += Math.max(0, weaponKills[weapon.itemHash] ?? 0);
    }
  }
  return total;
}

function poolAlternativeStats(
  alternatives: readonly PerformanceAccumulator[],
): PerformanceSummary {
  const pooled = createAccumulator();
  for (const alt of alternatives) {
    pooled.games += alt.games;
    pooled.wins += alt.wins;
    pooled.kills += alt.kills;
    pooled.deaths += alt.deaths;
  }
  return summarizeAccumulator(pooled);
}

function buildPairingUnmetReason(
  anchor: PairingAnchorContext,
  partnerGameCounts: readonly number[],
  qualifyingCount: number,
  matchCount: number,
): AnchorInsightGapReason {
  const partnerSlotLabel =
    anchor.partnerSlot === 'kinetic' ? 'Kinetic' : 'Energy';

  if (partnerGameCounts.length === 0) {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `No paired ${partnerSlotLabel} weapons recorded across ${matchCount} ${matchCount === 1 ? 'match' : 'matches'}.`,
    };
  }
  if (partnerGameCounts.length < MIN_PAIRING_CANDIDATES) {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `Only 1 ${partnerSlotLabel} partner recorded — needs ${MIN_PAIRING_CANDIDATES}+ distinct partners with ${MIN_PAIRING_GAMES}+ matches each.`,
    };
  }
  if (qualifyingCount === 1) {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `Only 1 ${partnerSlotLabel} partner has ${MIN_PAIRING_GAMES}+ matches (next closest has ${partnerGameCounts[1]}/${MIN_PAIRING_GAMES}).`,
    };
  }
  return {
    kind: 'pairing',
    label: 'Best Pairing',
    detail: `Needs ${MIN_PAIRING_GAMES}+ matches on ${MIN_PAIRING_CANDIDATES}+ ${partnerSlotLabel} partners (most played has ${partnerGameCounts[0]}/${MIN_PAIRING_GAMES}).`,
  };
}

function evaluateCompanionWeaponPairing(
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): {
  insight?: CompanionWeaponPairingInsight;
  unmetReason?: AnchorInsightGapReason;
} {
  const anchor = resolvePairingAnchorContext(filters, weapons, snapshots);
  if (!anchor) {
    return {};
  }

  const byPartner = new Map<string, PairingAccumulator>();

  for (const match of scopedGearMatches) {
    const matchWeapons = resolveMatchWeapons(match, snapshots, weapons);
    const partner = matchWeapons.find(
      (item) => item.slot === anchor.partnerSlot,
    );
    if (!partner) {
      continue;
    }

    const anchorKillsInMatch = computeAnchorWeaponKillsInMatch(
      match,
      matchWeapons,
      anchor,
    );
    const partnerKillsInMatch = Math.max(
      0,
      match.weaponKills?.[partner.itemHash] ?? 0,
    );
    const hasWeaponKills = Boolean(
      match.weaponKills && Object.keys(match.weaponKills).length > 0,
    );
    const validSnapId = hasValidSnapshotId(match, snapshots);

    let entry = byPartner.get(partner.itemHash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        itemHash: partner.itemHash,
        name: partner.name,
        icon: partner.icon,
        itemTypeDisplayName: partner.itemTypeDisplayName,
        tierType: partner.tierType,
        slot: anchor.partnerSlot,
        anchorKills: 0,
        partnerKills: 0,
        killShareTotalKills: 0,
        hasWeaponKillTelemetry: false,
        snapshotIds: new Set<string>(),
      };
      byPartner.set(partner.itemHash, entry);
    }

    addMatchToAccumulator(entry, match);
    entry.anchorKills += anchorKillsInMatch;
    entry.partnerKills += partnerKillsInMatch;
    if (hasWeaponKills || anchorKillsInMatch > 0 || partnerKillsInMatch > 0) {
      entry.hasWeaponKillTelemetry = true;
      entry.killShareTotalKills += match.kills;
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
    (entry) => entry.games >= MIN_PAIRING_GAMES,
  );
  if (qualifying.length < MIN_PAIRING_CANDIDATES) {
    const sortedCounts = allEntries
      .map((entry) => entry.games)
      .sort((a, b) => b - a);
    return {
      unmetReason: buildPairingUnmetReason(
        anchor,
        sortedCounts,
        qualifying.length,
        scopedGearMatches.length,
      ),
    };
  }

  const ranked = qualifying
    .map((entry) => {
      const summary = summarizeAccumulator(entry);
      const hasKillShare =
        entry.killShareTotalKills > 0 && entry.hasWeaponKillTelemetry;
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
        loadoutCount: entry.snapshotIds.size,
        anchorKillSharePct: hasKillShare
          ? Math.round(
              calculatePercentage(entry.anchorKills, entry.killShareTotalKills),
            )
          : null,
        partnerKillSharePct: hasKillShare
          ? Math.round(
              calculatePercentage(
                entry.partnerKills,
                entry.killShareTotalKills,
              ),
            )
          : null,
      };
      return { candidate, raw: entry };
    })
    .sort((a, b) => compareByWinPctThenKd(a.candidate, b.candidate));

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const alternativesSummary = poolAlternativeStats(
    restEntries.map((item) => item.raw),
  );

  const allLoadoutIds = new Set<string>();
  for (const item of ranked) {
    for (const snapId of item.raw.snapshotIds) {
      allLoadoutIds.add(snapId);
    }
  }

  return {
    insight: {
      anchorLabel: anchor.anchorLabel,
      anchorSlot: anchor.anchorSlot,
      partnerSlot: anchor.partnerSlot,
      qualifyingCount: ranked.length,
      loadoutCount: allLoadoutIds.size,
      top: topEntry.candidate,
      alternatives: restEntries
        .slice(0, MAX_COMPARISON_ALTERNATIVES)
        .map((item) => item.candidate),
      winPctDelta: topEntry.candidate.winPct - alternativesSummary.winPct,
      kdDelta: roundTwoDecimals(topEntry.candidate.kd - alternativesSummary.kd),
    },
  };
}

export function deriveCompanionWeaponPairingInsight(
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): CompanionWeaponPairingInsight | undefined {
  return evaluateCompanionWeaponPairing(
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  ).insight;
}

function buildExoticUnmetReason(
  anchorLabel: string,
  exoticGameCounts: readonly number[],
  qualifyingCount: number,
): AnchorInsightGapReason {
  if (exoticGameCounts.length === 0) {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: 'No Exotic armor snapshots recorded across these matches.',
    };
  }
  if (exoticGameCounts.length < MIN_EXOTIC_SYNERGY_CANDIDATES) {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: `Only 1 Exotic armor worn with ${anchorLabel} — needs ${MIN_EXOTIC_SYNERGY_CANDIDATES}+ Exotics with ${MIN_EXOTIC_SYNERGY_GAMES}+ matches each.`,
    };
  }
  if (qualifyingCount === 1) {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: `Only 1 Exotic armor has ${MIN_EXOTIC_SYNERGY_GAMES}+ matches (next closest has ${exoticGameCounts[1]}/${MIN_EXOTIC_SYNERGY_GAMES}).`,
    };
  }
  return {
    kind: 'exotic',
    label: 'Best Exotic Pairing',
    detail: `Needs ${MIN_EXOTIC_SYNERGY_GAMES}+ matches on ${MIN_EXOTIC_SYNERGY_CANDIDATES}+ Exotics (most played has ${exoticGameCounts[0]}/${MIN_EXOTIC_SYNERGY_GAMES}).`,
  };
}

function evaluateExoticArmorSynergy(
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): {
  insight?: ExoticArmorSynergyInsight;
  unmetReason?: AnchorInsightGapReason;
} {
  if (filters.exoticArmor) {
    return {};
  }

  const hasWeaponFilter = Boolean(
    filters.kinetic ||
    filters.kineticType ||
    filters.energy ||
    filters.energyType ||
    filters.power ||
    filters.powerType,
  );
  if (!hasWeaponFilter) {
    return {};
  }

  const byExotic = new Map<string, ExoticAccumulator>();

  for (const match of scopedGearMatches) {
    const snap = resolveMatchGearSnapshot(match, snapshots);
    const exotic = snap?.exoticArmor;
    if (!exotic) {
      continue;
    }
    const hash = String(exotic.itemHash);
    if (!hash || hash === '0') {
      continue;
    }

    let entry = byExotic.get(hash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        itemHash: hash,
        name: exotic.name?.trim() || FALLBACK_EXOTIC_ARMOR_NAME,
        icon: exotic.icon,
        itemTypeDisplayName: exotic.itemTypeDisplayName?.trim() || undefined,
        tierType: exotic.tierType || EXOTIC_TIER_TYPE,
      };
      byExotic.set(hash, entry);
    }

    addMatchToAccumulator(entry, match);
    if (!entry.icon && exotic.icon) {
      entry.icon = exotic.icon;
    }
    if (!entry.itemTypeDisplayName && exotic.itemTypeDisplayName) {
      entry.itemTypeDisplayName = exotic.itemTypeDisplayName.trim() || undefined;
    }
  }

  const anchorLabel = resolveActiveAnchorLabel(filters, weapons, snapshots);
  const allEntries = [...byExotic.values()];
  const qualifying = allEntries.filter(
    (entry) => entry.games >= MIN_EXOTIC_SYNERGY_GAMES,
  );
  if (qualifying.length < MIN_EXOTIC_SYNERGY_CANDIDATES) {
    const sortedCounts = allEntries
      .map((entry) => entry.games)
      .sort((a, b) => b - a);
    return {
      unmetReason: buildExoticUnmetReason(
        anchorLabel,
        sortedCounts,
        qualifying.length,
      ),
    };
  }

  const ranked = qualifying
    .map((entry) => {
      const summary = summarizeAccumulator(entry);
      const candidate: ExoticSynergyCandidate = {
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
    .sort((a, b) => compareByWinPctThenKd(a.candidate, b.candidate));

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const alternativesSummary = poolAlternativeStats(
    restEntries.map((item) => item.raw),
  );

  return {
    insight: {
      anchorLabel,
      qualifyingCount: ranked.length,
      top: topEntry.candidate,
      alternatives: restEntries
        .slice(0, MAX_COMPARISON_ALTERNATIVES)
        .map((item) => item.candidate),
      winPctDelta: topEntry.candidate.winPct - alternativesSummary.winPct,
      kdDelta: roundTwoDecimals(topEntry.candidate.kd - alternativesSummary.kd),
    },
  };
}

export function deriveExoticArmorSynergyInsight(
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): ExoticArmorSynergyInsight | undefined {
  return evaluateExoticArmorSynergy(
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  ).insight;
}

function pickBestPivotCandidate(
  accumulators: Iterable<PivotAccumulator>,
  gearStats: PerformanceSummary,
): MapFitPivotSuggestion | undefined {
  const candidates: MapFitPivotSuggestion[] = [];

  for (const acc of accumulators) {
    if (acc.games < MIN_MAP_PIVOT_GAMES) {
      continue;
    }
    const summary = summarizeAccumulator(acc);
    const beatsKd = summary.kd > gearStats.kd;
    const beatsWinPct =
      summary.winPct > gearStats.winPct &&
      summary.kd >= gearStats.kd - PIVOT_KD_TOLERANCE;
    if (!beatsKd && !beatsWinPct) {
      continue;
    }
    candidates.push({
      kind: acc.kind,
      id: acc.id,
      name: acc.name,
      subtitle: acc.subtitle,
      icon: acc.icon,
      tierType: acc.tierType,
      slot: acc.slot,
      games: summary.games,
      wins: summary.wins,
      losses: summary.losses,
      winPct: summary.winPct,
      kd: summary.kd,
      kdGain: roundTwoDecimals(summary.kd - gearStats.kd),
      winPctGain: summary.winPct - gearStats.winPct,
    });
  }

  candidates.sort(compareByKdThenWinPct);
  return candidates[0];
}

function collectSlotWeaponPivots(
  alternativeMatches: readonly TelemetryMatch[],
  slot: TelemetryWeaponSlot,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): {
  byWeapon: Map<string, PivotAccumulator>;
  byType: Map<string, PivotAccumulator>;
} {
  const byWeapon = new Map<string, PivotAccumulator>();
  const byType = new Map<string, PivotAccumulator>();

  for (const match of alternativeMatches) {
    const matchWeapons = resolveMatchWeapons(match, snapshots, weapons);
    const slotWeapons = matchWeapons.filter((item) => item.slot === slot);
    const seenTypes = new Set<string>();

    for (const weapon of slotWeapons) {
      let weaponEntry = byWeapon.get(weapon.itemHash);
      if (!weaponEntry) {
        weaponEntry = {
          ...createAccumulator(),
          kind: 'weapon',
          id: weapon.itemHash,
          name: weapon.name,
          subtitle: weapon.itemTypeDisplayName,
          icon: weapon.icon,
          tierType: weapon.tierType,
          slot,
        };
        byWeapon.set(weapon.itemHash, weaponEntry);
      }
      addMatchToAccumulator(weaponEntry, match);
      if (!weaponEntry.icon && weapon.icon) {
        weaponEntry.icon = weapon.icon;
      }

      if (weapon.itemTypeDisplayName && !seenTypes.has(weapon.itemTypeDisplayName)) {
        seenTypes.add(weapon.itemTypeDisplayName);
        let typeEntry = byType.get(weapon.itemTypeDisplayName);
        if (!typeEntry) {
          typeEntry = {
            ...createAccumulator(),
            kind: 'weaponType',
            id: weapon.itemTypeDisplayName,
            name: weapon.itemTypeDisplayName,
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
  alternativeMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
): Map<string, PivotAccumulator> {
  const byExotic = new Map<string, PivotAccumulator>();

  for (const match of alternativeMatches) {
    const snap = resolveMatchGearSnapshot(match, snapshots);
    const exotic = snap?.exoticArmor;
    if (!exotic) {
      continue;
    }
    const hash = String(exotic.itemHash);
    if (!hash || hash === '0') {
      continue;
    }
    let entry = byExotic.get(hash);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        kind: 'exoticArmor',
        id: hash,
        name: exotic.name?.trim() || FALLBACK_EXOTIC_ARMOR_NAME,
        subtitle: exotic.itemTypeDisplayName?.trim() || undefined,
        icon: exotic.icon,
        tierType: exotic.tierType || EXOTIC_TIER_TYPE,
      };
      byExotic.set(hash, entry);
    }
    addMatchToAccumulator(entry, match);
  }

  return byExotic;
}

function collectLoadoutPivots(
  alternativeMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
): Map<string, PivotAccumulator> {
  const byLoadout = new Map<string, PivotAccumulator>();

  for (const match of alternativeMatches) {
    const snapId = hasValidSnapshotId(match, snapshots);
    if (!snapId) {
      continue;
    }
    let entry = byLoadout.get(snapId);
    if (!entry) {
      entry = {
        ...createAccumulator(),
        kind: 'loadout',
        id: snapId,
        name: snapshots[snapId]?.name?.trim() || FALLBACK_LOADOUT_NAME,
      };
      byLoadout.set(snapId, entry);
    }
    addMatchToAccumulator(entry, match);
  }

  return byLoadout;
}

function findBestMapPivot(
  alternativeMatches: readonly TelemetryMatch[],
  gearStats: PerformanceSummary,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): MapFitPivotSuggestion | undefined {
  const hasKinetic = Boolean(filters.kinetic || filters.kineticType);
  const hasEnergy = Boolean(filters.energy || filters.energyType);
  const hasPower = Boolean(filters.power || filters.powerType);

  if (hasKinetic && !hasEnergy && !hasPower) {
    const { byWeapon, byType } = collectSlotWeaponPivots(
      alternativeMatches,
      'kinetic',
      snapshots,
      weapons,
    );
    return (
      pickBestPivotCandidate(byWeapon.values(), gearStats) ??
      pickBestPivotCandidate(byType.values(), gearStats) ??
      pickBestPivotCandidate(
        collectLoadoutPivots(alternativeMatches, snapshots).values(),
        gearStats,
      )
    );
  }

  if (hasEnergy && !hasKinetic && !hasPower) {
    const { byWeapon, byType } = collectSlotWeaponPivots(
      alternativeMatches,
      'energy',
      snapshots,
      weapons,
    );
    return (
      pickBestPivotCandidate(byWeapon.values(), gearStats) ??
      pickBestPivotCandidate(byType.values(), gearStats) ??
      pickBestPivotCandidate(
        collectLoadoutPivots(alternativeMatches, snapshots).values(),
        gearStats,
      )
    );
  }

  if (hasPower && !hasKinetic && !hasEnergy) {
    const { byWeapon, byType } = collectSlotWeaponPivots(
      alternativeMatches,
      'power',
      snapshots,
      weapons,
    );
    return (
      pickBestPivotCandidate(byWeapon.values(), gearStats) ??
      pickBestPivotCandidate(byType.values(), gearStats) ??
      pickBestPivotCandidate(
        collectLoadoutPivots(alternativeMatches, snapshots).values(),
        gearStats,
      )
    );
  }

  if (!hasKinetic && !hasEnergy && !hasPower && filters.exoticArmor) {
    return (
      pickBestPivotCandidate(
        collectExoticArmorPivots(alternativeMatches, snapshots).values(),
        gearStats,
      ) ??
      pickBestPivotCandidate(
        collectLoadoutPivots(alternativeMatches, snapshots).values(),
        gearStats,
      )
    );
  }

  const loadoutPivot = pickBestPivotCandidate(
    collectLoadoutPivots(alternativeMatches, snapshots).values(),
    gearStats,
  );
  if (loadoutPivot) {
    return loadoutPivot;
  }

  const { byWeapon } = collectSlotWeaponPivots(
    alternativeMatches,
    'kinetic',
    snapshots,
    weapons,
  );
  return pickBestPivotCandidate(byWeapon.values(), gearStats);
}

function buildMapFitUnmetReason(
  anchorLabel: string,
  eligibleMapsCount: number,
): AnchorInsightGapReason {
  if (eligibleMapsCount === 0) {
    return {
      kind: 'mapFit',
      label: 'Map Fit & Pivots',
      detail: `Needs ${MIN_MAP_FIT_GEAR_GAMES}+ matches with ${anchorLabel} and ${MIN_MAP_FIT_BASELINE_OTHER_GAMES}+ matches on other gear on the same map.`,
    };
  }
  return {
    kind: 'mapFit',
    label: 'Map Fit & Pivots',
    detail: `${anchorLabel} met or beat your baseline across all ${eligibleMapsCount} eligible ${eligibleMapsCount === 1 ? 'map' : 'maps'} in this window.`,
  };
}

function evaluateGearMapFit(
  scopedBaselineMatches: readonly TelemetryMatch[],
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): {
  insight?: GearMapFitInsight;
  unmetReason?: AnchorInsightGapReason;
} {
  if (!hasActiveMetricsGearFilter(filters)) {
    return {};
  }

  const matchedIds = new Set(scopedGearMatches.map((match) => match.activityId));
  const baselineByMap = new Map<string, TelemetryMatch[]>();

  for (const match of scopedBaselineMatches) {
    const location = match.location?.trim();
    if (!location) {
      continue;
    }
    const existing = baselineByMap.get(location);
    if (existing) {
      existing.push(match);
    } else {
      baselineByMap.set(location, [match]);
    }
  }

  const issues: MapFitIssue[] = [];
  let eligibleMapsCount = 0;

  for (const [location, mapBaselineMatches] of baselineByMap.entries()) {
    const gearMatches: TelemetryMatch[] = [];
    const alternativeMatches: TelemetryMatch[] = [];

    for (const match of mapBaselineMatches) {
      if (matchedIds.has(match.activityId)) {
        gearMatches.push(match);
      } else {
        alternativeMatches.push(match);
      }
    }

    if (
      gearMatches.length < MIN_MAP_FIT_GEAR_GAMES ||
      alternativeMatches.length < MIN_MAP_FIT_BASELINE_OTHER_GAMES
    ) {
      continue;
    }

    eligibleMapsCount += 1;

    const gearStats = summarizeMatchList(gearMatches);
    const baselineStats = summarizeMatchList(mapBaselineMatches);
    const kdDelta = roundTwoDecimals(gearStats.kd - baselineStats.kd);
    const winPctDelta = gearStats.winPct - baselineStats.winPct;

    const underperformsKd = kdDelta <= -MAP_UNDERPERFORM_KD_DELTA;
    const underperformsWinPct = winPctDelta <= -MAP_UNDERPERFORM_WIN_PCT_DELTA;

    if (!underperformsKd && !underperformsWinPct) {
      continue;
    }

    const pivot = findBestMapPivot(
      alternativeMatches,
      gearStats,
      snapshots,
      weapons,
      filters,
    );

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
      pivot,
    });
  }

  const anchorLabel = resolveActiveAnchorLabel(filters, weapons, snapshots);
  if (issues.length === 0) {
    return {
      unmetReason: buildMapFitUnmetReason(anchorLabel, eligibleMapsCount),
    };
  }

  issues.sort((a, b) => {
    if (a.kdDelta !== b.kdDelta) return a.kdDelta - b.kdDelta;
    if (a.winPctDelta !== b.winPctDelta) return a.winPctDelta - b.winPctDelta;
    if (b.gearGames !== a.gearGames) return b.gearGames - a.gearGames;
    return a.location.localeCompare(b.location);
  });

  return {
    insight: {
      anchorLabel,
      maps: issues.slice(0, MAX_MAP_FIT_INSIGHTS),
    },
  };
}

export function deriveGearMapFitInsight(
  scopedBaselineMatches: readonly TelemetryMatch[],
  scopedGearMatches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
): GearMapFitInsight | undefined {
  return evaluateGearMapFit(
    scopedBaselineMatches,
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  ).insight;
}

export function deriveMetricsAnchorGearInsights({
  scopedBaselineMatches,
  scopedGearMatches,
  snapshots,
  weapons,
  filters,
}: DeriveMetricsAnchorGearInsightsParams): MetricsAnchorGearInsights | undefined {
  if (!hasActiveMetricsGearFilter(filters) || scopedGearMatches.length === 0) {
    return undefined;
  }

  const pairing = evaluateCompanionWeaponPairing(
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  );
  const exotic = evaluateExoticArmorSynergy(
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  );
  const mapFit = evaluateGearMapFit(
    scopedBaselineMatches,
    scopedGearMatches,
    snapshots,
    weapons,
    filters,
  );

  const unmetReasons: AnchorInsightGapReason[] = [];
  if (pairing.unmetReason) unmetReasons.push(pairing.unmetReason);
  if (exotic.unmetReason) unmetReasons.push(exotic.unmetReason);
  if (mapFit.unmetReason) unmetReasons.push(mapFit.unmetReason);

  return {
    anchorLabel: resolveActiveAnchorLabel(filters, weapons, snapshots),
    matchCount: scopedGearMatches.length,
    companionPairing: pairing.insight,
    exoticSynergy: exotic.insight,
    mapFit: mapFit.insight,
    unmetReasons,
  };
}
