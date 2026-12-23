import type { GameMode } from '~/api';
import { calculatePercentage, calculateRatio } from '~/calculations/precision';

import type {
  ModeBucket,
  PerformanceAccumulator,
  PerformanceSummary,
  WeaponKillAccumulator,
  WeaponKillSummary,
} from './types';

export const THREE_V_THREE_MODE_ORDER: readonly GameMode[] = [
  'trials',
  'competitive',
];

export const SIX_V_SIX_MODE_ORDER: readonly GameMode[] = [
  'quickplay',
  'ironBanner',
];

const ALL_MODES_ORDER: readonly GameMode[] = [
  ...THREE_V_THREE_MODE_ORDER,
  ...SIX_V_SIX_MODE_ORDER,
];

export interface MatchStatSample {
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly won: boolean;
  readonly estimatedGameMode?: GameMode;
}

export function roundTwoDecimals(value: number): number {
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function computeNullableDelta(
  primary: number | null,
  baseline: number | null,
): number | null {
  if (primary === null || baseline === null) {
    return null;
  }
  return primary - baseline;
}

export function classifyModeBucket(
  gameMode?: GameMode,
): ModeBucket | undefined {
  if (gameMode === 'trials' || gameMode === 'competitive') {
    return 'threeVsThree';
  }
  if (gameMode === 'quickplay' || gameMode === 'ironBanner') {
    return 'sixVsSix';
  }
  return undefined;
}

function getOrderForBucket(bucket?: ModeBucket): readonly GameMode[] {
  if (bucket === 'threeVsThree') {
    return THREE_V_THREE_MODE_ORDER;
  }
  if (bucket === 'sixVsSix') {
    return SIX_V_SIX_MODE_ORDER;
  }
  return ALL_MODES_ORDER;
}

export function orderModesForBucket(
  modes: ReadonlySet<GameMode>,
  bucket?: ModeBucket,
): GameMode[] {
  return getOrderForBucket(bucket).filter((mode) => modes.has(mode));
}

export function createAccumulator(): PerformanceAccumulator {
  return { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0 };
}

export function addMatchToAccumulator(
  acc: PerformanceAccumulator,
  match: MatchStatSample,
): void {
  acc.games += 1;
  acc.wins += match.won ? 1 : 0;
  acc.kills += match.kills;
  acc.deaths += match.deaths;
  acc.assists += match.assists;
}

export function summarizeAccumulator(
  acc: PerformanceAccumulator,
): PerformanceSummary {
  const losses = acc.games - acc.wins;
  const winPct =
    acc.games > 0 ? Math.round(calculatePercentage(acc.wins, acc.games)) : 0;
  const kd = acc.games > 0 ? calculateRatio(acc.kills, acc.deaths) : 0;
  const kda =
    acc.games > 0 ? calculateRatio(acc.kills + acc.assists, acc.deaths) : 0;

  return {
    games: acc.games,
    wins: acc.wins,
    losses,
    kills: acc.kills,
    deaths: acc.deaths,
    assists: acc.assists,
    winPct,
    kd,
    kda,
  };
}

export function summarizeMatches(
  matches: readonly MatchStatSample[],
): PerformanceSummary {
  const acc = createAccumulator();
  for (const match of matches) {
    addMatchToAccumulator(acc, match);
  }
  return summarizeAccumulator(acc);
}

export function poolAccumulators(
  accumulators: readonly PerformanceAccumulator[],
): PerformanceSummary {
  const pooled = createAccumulator();
  for (const acc of accumulators) {
    pooled.games += acc.games;
    pooled.wins += acc.wins;
    pooled.kills += acc.kills;
    pooled.deaths += acc.deaths;
    pooled.assists += acc.assists;
  }
  return summarizeAccumulator(pooled);
}

export function createKillAccumulator(): WeaponKillAccumulator {
  return {
    ...createAccumulator(),
    weaponKills: 0,
    precisionKills: 0,
    modes: new Set<GameMode>(),
  };
}

export function addKillSample(
  acc: WeaponKillAccumulator,
  match: MatchStatSample,
  weaponKills: number,
  precisionKills: number,
): void {
  const safeWeaponKills = Math.max(0, weaponKills);
  const clampedPrecision = Math.min(
    safeWeaponKills,
    Math.max(0, precisionKills),
  );
  addMatchToAccumulator(acc, match);
  acc.weaponKills += safeWeaponKills;
  acc.precisionKills += clampedPrecision;
  if (match.estimatedGameMode && match.estimatedGameMode !== 'allGameModes') {
    acc.modes.add(match.estimatedGameMode);
  }
}

export function summarizeKillStats(
  acc: WeaponKillAccumulator,
  bucket?: ModeBucket,
): WeaponKillSummary {
  const base = summarizeAccumulator(acc);
  const critKillPct =
    acc.weaponKills > 0
      ? Math.round(calculatePercentage(acc.precisionKills, acc.weaponKills))
      : null;

  return {
    ...base,
    weaponKills: acc.weaponKills,
    precisionKills: acc.precisionKills,
    critKillPct,
    modes: orderModesForBucket(acc.modes, bucket),
  };
}

export function poolKillAccumulators(
  accumulators: readonly WeaponKillAccumulator[],
  bucket?: ModeBucket,
): WeaponKillSummary {
  const pooled = createKillAccumulator();
  for (const acc of accumulators) {
    pooled.games += acc.games;
    pooled.wins += acc.wins;
    pooled.kills += acc.kills;
    pooled.deaths += acc.deaths;
    pooled.assists += acc.assists;
    pooled.weaponKills += acc.weaponKills;
    pooled.precisionKills += acc.precisionKills;
    for (const mode of acc.modes) {
      pooled.modes.add(mode);
    }
  }
  return summarizeKillStats(pooled, bucket);
}

export function computeCritKillPct(
  precisionKills: number,
  weaponKills: number,
): number | null {
  if (weaponKills <= 0) {
    return null;
  }
  const clamped = Math.min(weaponKills, Math.max(0, precisionKills));
  return Math.round(calculatePercentage(clamped, weaponKills));
}

export function compareByWinPctThenKd(
  a: {
    readonly winPct: number;
    readonly kd: number;
    readonly games: number;
    readonly name: string;
  },
  b: {
    readonly winPct: number;
    readonly kd: number;
    readonly games: number;
    readonly name: string;
  },
): number {
  return (
    b.winPct - a.winPct ||
    b.kd - a.kd ||
    b.games - a.games ||
    a.name.localeCompare(b.name)
  );
}

export function compareByKdThenWinPct(
  a: {
    readonly kd: number;
    readonly winPct: number;
    readonly games: number;
    readonly name: string;
  },
  b: {
    readonly kd: number;
    readonly winPct: number;
    readonly games: number;
    readonly name: string;
  },
): number {
  return (
    b.kd - a.kd ||
    b.winPct - a.winPct ||
    b.games - a.games ||
    a.name.localeCompare(b.name)
  );
}

export function compareByWinPctKdGamesKey(
  a: {
    readonly winPct: number;
    readonly kd: number;
    readonly games: number;
    readonly key: string;
  },
  b: {
    readonly winPct: number;
    readonly kd: number;
    readonly games: number;
    readonly key: string;
  },
): number {
  return (
    b.winPct - a.winPct ||
    b.kd - a.kd ||
    b.games - a.games ||
    a.key.localeCompare(b.key)
  );
}

export function compareByGamesThenName(
  a: { readonly games: number; readonly name: string },
  b: { readonly games: number; readonly name: string },
): number {
  return b.games - a.games || a.name.localeCompare(b.name);
}
