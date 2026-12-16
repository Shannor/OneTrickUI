import type {
  GameMode,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryTraitPerk,
  TelemetryWeaponSummary,
} from '~/api';
import { calculatePercentage, calculateRatio } from '~/calculations/precision';

export const MIN_ROLL_COMPARISON_GAMES = 5;
export const MIN_ROLL_MODE_SPLIT_GAMES = 3;
export const MIN_ROLL_CANDIDATES = 2;
export const MAX_ROLL_COMPARISON_ALTERNATIVES = 3;

const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
const FALLBACK_PERK_NAME = 'Unknown Perk';
const ROLL_KEY_PERK_PREFIX = 'perks:';

export type RollComparisonWeaponSlot = 'kinetic' | 'energy' | 'power';
export type RollModeBucket = 'threeVsThree' | 'sixVsSix';

export interface NormalizedTraitPerk {
  hash: string;
  name: string;
  icon?: string;
}

const THREE_V_THREE_MODE_ORDER: readonly GameMode[] = ['trials', 'competitive'];
const SIX_V_SIX_MODE_ORDER: readonly GameMode[] = ['quickplay', 'ironBanner'];

export interface RollPerformanceStats {
  games: number;
  wins: number;
  losses: number;
  winPct: number;
  kd: number;
  weaponKills: number;
  precisionKills: number;
  critKillPct: number | null;
  meetsMinSample: boolean;
  modes: GameMode[];
}

export interface WeaponRollCandidate {
  rollKey: string;
  instanceId?: string;
  copyIndex?: number;
  traitPerks: NormalizedTraitPerk[];
  differentiatingPerks: NormalizedTraitPerk[];
  overall: RollPerformanceStats;
  threeVsThree: RollPerformanceStats;
  sixVsSix: RollPerformanceStats;
}

export interface RollModeWinner {
  mode: RollModeBucket;
  modes: GameMode[];
  rollKey: string;
  candidate: WeaponRollCandidate;
  qualifyingCount: number;
  winPctDelta: number;
  kdDelta: number;
  critKillPctDelta: number | null;
}

export interface WeaponRollComparisonInsight {
  weaponHash: string;
  weaponName: string;
  weaponIcon?: string;
  weaponTypeDisplayName?: string;
  weaponTierType: number;
  slot: RollComparisonWeaponSlot;
  totalAttributedMatches: number;
  unattributedMatches: number;
  qualifyingCount: number;
  sharedTraitPerks: NormalizedTraitPerk[];
  top: WeaponRollCandidate;
  alternatives: WeaponRollCandidate[];
  winPctDelta: number;
  kdDelta: number;
  critKillPctDelta: number | null;
  threeVsThreeModes: GameMode[];
  sixVsSixModes: GameMode[];
  threeVsThreeWinner?: RollModeWinner;
  sixVsSixWinner?: RollModeWinner;
  hasModeSplitDivergence: boolean;
}

export type WeaponRollComparisonGapCode =
  | 'no_trait_telemetry'
  | 'single_roll_recorded'
  | 'single_qualifying_roll'
  | 'insufficient_roll_samples';

export interface WeaponRollComparisonGap {
  code: WeaponRollComparisonGapCode;
  weaponHash: string;
  weaponName: string;
  slot: RollComparisonWeaponSlot;
  totalMatches: number;
  attributedMatches: number;
  unattributedMatches: number;
  distinctRollCount: number;
  qualifyingCount: number;
  topRollGames: number;
  secondRollGames: number;
  minGamesRequired: number;
  minRollsRequired: number;
}

export type WeaponRollComparisonEvaluation =
  | { status: 'not_applicable' }
  | { status: 'ready'; insight: WeaponRollComparisonInsight }
  | { status: 'insufficient_sample'; gap: WeaponRollComparisonGap };

export interface AnchorWeaponTarget {
  slot: RollComparisonWeaponSlot;
  weaponHash: string;
}

export interface DeriveWeaponRollComparisonParams {
  matches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  anchorWeapons: readonly AnchorWeaponTarget[];
}

interface RollStatsAccumulator {
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  weaponKills: number;
  precisionKills: number;
  modes: Set<GameMode>;
}

interface RollGroupAccumulator {
  rollKey: string;
  perkNameSignature: string;
  instanceId?: string;
  traitPerks: NormalizedTraitPerk[];
  overall: RollStatsAccumulator;
  threeVsThree: RollStatsAccumulator;
  sixVsSix: RollStatsAccumulator;
}

function roundTwoDecimals(value: number): number {
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function createRollStatsAccumulator(): RollStatsAccumulator {
  return {
    games: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    weaponKills: 0,
    precisionKills: 0,
    modes: new Set<GameMode>(),
  };
}

function orderBucketModes(
  modes: ReadonlySet<GameMode>,
  bucket?: RollModeBucket,
): GameMode[] {
  const order =
    bucket === 'threeVsThree'
      ? THREE_V_THREE_MODE_ORDER
      : bucket === 'sixVsSix'
        ? SIX_V_SIX_MODE_ORDER
        : [...THREE_V_THREE_MODE_ORDER, ...SIX_V_SIX_MODE_ORDER];
  return order.filter((mode) => modes.has(mode));
}

function addMatchToRollStats(
  acc: RollStatsAccumulator,
  match: TelemetryMatch,
  weaponKills: number,
  precisionKills: number,
): void {
  acc.games += 1;
  acc.wins += match.won ? 1 : 0;
  acc.kills += match.kills;
  acc.deaths += match.deaths;
  acc.weaponKills += weaponKills;
  acc.precisionKills += precisionKills;
  if (match.estimatedGameMode && match.estimatedGameMode !== 'allGameModes') {
    acc.modes.add(match.estimatedGameMode);
  }
}

function summarizeRollStats(
  acc: RollStatsAccumulator,
  minGames: number,
  bucket?: RollModeBucket,
): RollPerformanceStats {
  const losses = acc.games - acc.wins;
  const winPct =
    acc.games > 0 ? Math.round(calculatePercentage(acc.wins, acc.games)) : 0;
  const kd = acc.games > 0 ? calculateRatio(acc.kills, acc.deaths) : 0;
  const critKillPct =
    acc.weaponKills > 0
      ? Math.round(calculatePercentage(acc.precisionKills, acc.weaponKills))
      : null;

  return {
    games: acc.games,
    wins: acc.wins,
    losses,
    winPct,
    kd,
    weaponKills: acc.weaponKills,
    precisionKills: acc.precisionKills,
    critKillPct,
    meetsMinSample: acc.games >= minGames,
    modes: orderBucketModes(acc.modes, bucket),
  };
}

function poolRollStats(
  items: readonly RollStatsAccumulator[],
  minGames: number,
  bucket?: RollModeBucket,
): RollPerformanceStats {
  const pooled = createRollStatsAccumulator();
  for (const item of items) {
    pooled.games += item.games;
    pooled.wins += item.wins;
    pooled.kills += item.kills;
    pooled.deaths += item.deaths;
    pooled.weaponKills += item.weaponKills;
    pooled.precisionKills += item.precisionKills;
    for (const mode of item.modes) {
      pooled.modes.add(mode);
    }
  }
  return summarizeRollStats(pooled, minGames, bucket);
}

function collectBucketModes(
  groups: readonly RollGroupAccumulator[],
  bucket: RollModeBucket,
): GameMode[] {
  const seen = new Set<GameMode>();
  for (const group of groups) {
    const source =
      bucket === 'threeVsThree' ? group.threeVsThree.modes : group.sixVsSix.modes;
    for (const mode of source) {
      seen.add(mode);
    }
  }
  return orderBucketModes(seen, bucket);
}

function computeNullableDelta(
  primary: number | null,
  baseline: number | null,
): number | null {
  if (primary === null || baseline === null) {
    return null;
  }
  return primary - baseline;
}

export function classifyRollModeBucket(
  gameMode?: GameMode,
): RollModeBucket | undefined {
  if (gameMode === 'trials' || gameMode === 'competitive') {
    return 'threeVsThree';
  }
  if (gameMode === 'quickplay' || gameMode === 'ironBanner') {
    return 'sixVsSix';
  }
  return undefined;
}

export function normalizeTraitPerkNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function normalizeWeaponTraitPerks(
  perks?: readonly TelemetryTraitPerk[],
): NormalizedTraitPerk[] {
  if (!perks || perks.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: NormalizedTraitPerk[] = [];
  for (const perk of perks) {
    const hash = String(perk.hash);
    if (!hash || hash === '0' || seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    normalized.push({
      hash,
      name: perk.name?.trim() || FALLBACK_PERK_NAME,
      icon: perk.icon?.trim() || undefined,
    });
  }
  return normalized;
}

export function buildTraitPerkSignature(
  traitPerks: readonly NormalizedTraitPerk[],
): string {
  return [...new Set(traitPerks.map((perk) => perk.hash))].sort().join(',');
}

function buildTraitPerkNameSignature(
  traitPerks: readonly NormalizedTraitPerk[],
): string {
  return [
    ...new Set(traitPerks.map((perk) => normalizeTraitPerkNameKey(perk.name))),
  ]
    .sort()
    .join(',');
}

export function buildWeaponRollKey(
  weaponHash: string,
  instanceId: string | undefined,
  traitPerks: readonly NormalizedTraitPerk[],
): string | undefined {
  const trimmedWeaponHash = weaponHash.trim();
  if (!trimmedWeaponHash || trimmedWeaponHash === '0' || traitPerks.length === 0) {
    return undefined;
  }
  const signature = buildTraitPerkSignature(traitPerks);
  if (!signature) {
    return undefined;
  }
  const trimmedInstance = instanceId?.trim();
  if (trimmedInstance) {
    return `${trimmedWeaponHash}:${trimmedInstance}:${signature}`;
  }
  return `${trimmedWeaponHash}:${ROLL_KEY_PERK_PREFIX}${signature}`;
}

function resolveSlotWeaponForMatch(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  slot: RollComparisonWeaponSlot,
): TelemetryWeaponSummary | undefined {
  if (
    match.snapshotConfidence === 'noMatch' ||
    match.snapshotConfidence === 'notFound'
  ) {
    return undefined;
  }

  const original = match.originalSnapshotId
    ? snapshots[match.originalSnapshotId]
    : undefined;
  const primary = match.snapshotId ? snapshots[match.snapshotId] : undefined;

  return original?.[slot] ?? primary?.[slot];
}

function compareRankedRolls(
  a: { stats: RollPerformanceStats; rollKey: string },
  b: { stats: RollPerformanceStats; rollKey: string },
): number {
  if (b.stats.winPct !== a.stats.winPct) return b.stats.winPct - a.stats.winPct;
  if (b.stats.kd !== a.stats.kd) return b.stats.kd - a.stats.kd;
  if (b.stats.games !== a.stats.games) return b.stats.games - a.stats.games;
  return a.rollKey.localeCompare(b.rollKey);
}

function computeSharedPerkNameKeys(
  groups: readonly RollGroupAccumulator[],
): Set<string> {
  if (groups.length < 2) {
    return new Set();
  }
  const shared = new Set(
    groups[0].traitPerks.map((perk) => normalizeTraitPerkNameKey(perk.name)),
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

function evaluateModeWinner(
  mode: RollModeBucket,
  qualifyingGroups: readonly RollGroupAccumulator[],
  candidateByRollKey: ReadonlyMap<string, WeaponRollCandidate>,
): RollModeWinner | undefined {
  const modeEntries = qualifyingGroups
    .map((group) => {
      const raw = mode === 'threeVsThree' ? group.threeVsThree : group.sixVsSix;
      return {
        rollKey: group.rollKey,
        raw,
        stats: summarizeRollStats(raw, MIN_ROLL_MODE_SPLIT_GAMES, mode),
      };
    })
    .filter((entry) => entry.stats.meetsMinSample);

  if (modeEntries.length < MIN_ROLL_CANDIDATES) {
    return undefined;
  }

  modeEntries.sort(compareRankedRolls);

  const winner = modeEntries[0];
  const winnerCandidate = candidateByRollKey.get(winner.rollKey);
  if (!winnerCandidate) {
    return undefined;
  }
  const restSummary = poolRollStats(
    modeEntries.slice(1).map((entry) => entry.raw),
    MIN_ROLL_MODE_SPLIT_GAMES,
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
    modes: orderBucketModes(modesPresent, mode),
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
  weaponHash: string,
  slot: RollComparisonWeaponSlot,
  weapons: Record<string, TelemetryWeaponSummary>,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): {
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
} {
  const dict = weapons[weaponHash];
  let snapMatch: TelemetryWeaponSummary | undefined;
  for (const snap of Object.values(snapshots)) {
    const candidate = snap[slot];
    if (candidate && String(candidate.itemHash) === weaponHash) {
      snapMatch = candidate;
      break;
    }
  }

  return {
    name:
      snapMatch?.name?.trim() || dict?.name?.trim() || FALLBACK_WEAPON_NAME,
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
): WeaponRollComparisonGapCode {
  if (attributedMatches === 0) return 'no_trait_telemetry';
  if (distinctRollCount < MIN_ROLL_CANDIDATES) return 'single_roll_recorded';
  if (qualifyingCount === 1) return 'single_qualifying_roll';
  return 'insufficient_roll_samples';
}

function evaluateSingleAnchorWeapon(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  target: AnchorWeaponTarget,
): WeaponRollComparisonEvaluation {
  const { slot, weaponHash } = target;
  if (!weaponHash || weaponHash === '0') {
    return { status: 'not_applicable' };
  }

  const groupsByRollKey = new Map<string, RollGroupAccumulator>();
  let totalMatches = 0;
  let attributedMatches = 0;
  let unattributedMatches = 0;

  for (const match of matches) {
    const slotWeapon = resolveSlotWeaponForMatch(match, snapshots, slot);
    const hasEquippedMatch =
      slotWeapon !== undefined && String(slotWeapon.itemHash) === weaponHash;
    const rawWeaponKills = Math.max(0, match.weaponKills?.[weaponHash] ?? 0);

    if (!hasEquippedMatch && rawWeaponKills === 0) {
      continue;
    }

    totalMatches += 1;

    if (!hasEquippedMatch) {
      unattributedMatches += 1;
      continue;
    }

    const traitPerks = normalizeWeaponTraitPerks(slotWeapon.traitPerks);
    const rollKey = buildWeaponRollKey(
      weaponHash,
      slotWeapon.instanceId,
      traitPerks,
    );
    if (!rollKey) {
      unattributedMatches += 1;
      continue;
    }

    attributedMatches += 1;
    const rawPrecisionKills = Math.max(
      0,
      match.weaponPrecisionKills?.[weaponHash] ?? 0,
    );
    const clampedPrecisionKills = Math.min(rawWeaponKills, rawPrecisionKills);

    let group = groupsByRollKey.get(rollKey);
    if (!group) {
      group = {
        rollKey,
        perkNameSignature: buildTraitPerkNameSignature(traitPerks),
        instanceId: slotWeapon.instanceId?.trim() || undefined,
        traitPerks,
        overall: createRollStatsAccumulator(),
        threeVsThree: createRollStatsAccumulator(),
        sixVsSix: createRollStatsAccumulator(),
      };
      groupsByRollKey.set(rollKey, group);
    }

    addMatchToRollStats(
      group.overall,
      match,
      rawWeaponKills,
      clampedPrecisionKills,
    );

    const modeBucket = classifyRollModeBucket(match.estimatedGameMode);
    if (modeBucket === 'threeVsThree') {
      addMatchToRollStats(
        group.threeVsThree,
        match,
        rawWeaponKills,
        clampedPrecisionKills,
      );
    } else if (modeBucket === 'sixVsSix') {
      addMatchToRollStats(
        group.sixVsSix,
        match,
        rawWeaponKills,
        clampedPrecisionKills,
      );
    }
  }

  if (totalMatches === 0) {
    return { status: 'not_applicable' };
  }

  const weaponMeta = resolveAnchorWeaponMeta(
    weaponHash,
    slot,
    weapons,
    snapshots,
  );
  const allGroups = [...groupsByRollKey.values()];
  const qualifyingGroups = allGroups.filter(
    (group) => group.overall.games >= MIN_ROLL_COMPARISON_GAMES,
  );

  if (qualifyingGroups.length < MIN_ROLL_CANDIDATES) {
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
        minGamesRequired: MIN_ROLL_COMPARISON_GAMES,
        minRollsRequired: MIN_ROLL_CANDIDATES,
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
      const overall = summarizeRollStats(
        group.overall,
        MIN_ROLL_COMPARISON_GAMES,
      );
      const threeVsThree = summarizeRollStats(
        group.threeVsThree,
        MIN_ROLL_MODE_SPLIT_GAMES,
        'threeVsThree',
      );
      const sixVsSix = summarizeRollStats(
        group.sixVsSix,
        MIN_ROLL_MODE_SPLIT_GAMES,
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
    .sort(compareRankedRolls);

  const topEntry = ranked[0];
  const restEntries = ranked.slice(1);
  const restSummary = poolRollStats(
    restEntries.map((entry) => entry.group.overall),
    MIN_ROLL_COMPARISON_GAMES,
  );

  const candidateByRollKey = new Map(
    ranked.map((entry) => [entry.rollKey, entry.candidate]),
  );
  const threeVsThreeModes = collectBucketModes(qualifyingGroups, 'threeVsThree');
  const sixVsSixModes = collectBucketModes(qualifyingGroups, 'sixVsSix');
  const threeVsThreeWinner = evaluateModeWinner(
    'threeVsThree',
    qualifyingGroups,
    candidateByRollKey,
  );
  const sixVsSixWinner = evaluateModeWinner(
    'sixVsSix',
    qualifyingGroups,
    candidateByRollKey,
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
        .slice(0, MAX_ROLL_COMPARISON_ALTERNATIVES)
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

export function deriveWeaponRollComparison({
  matches,
  snapshots,
  weapons,
  anchorWeapons,
}: DeriveWeaponRollComparisonParams): WeaponRollComparisonEvaluation {
  if (anchorWeapons.length === 0 || matches.length === 0) {
    return { status: 'not_applicable' };
  }

  let firstGap: WeaponRollComparisonEvaluation | undefined;
  for (const target of anchorWeapons) {
    const result = evaluateSingleAnchorWeapon(
      matches,
      snapshots,
      weapons,
      target,
    );
    if (result.status === 'ready') {
      return result;
    }
    if (result.status === 'insufficient_sample' && !firstGap) {
      firstGap = result;
    }
  }

  return firstGap ?? { status: 'not_applicable' };
}
