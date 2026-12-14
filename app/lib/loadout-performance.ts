import type { GameMode, LoadoutComparisonSplit } from '~/api';
import { parseGameMode } from '~/lib/query-params';

export type FireteamFilter =
  LoadoutComparisonSplit['fireteamContext'] | 'all' | 'solo-or-unknown';
export type PerformanceBreakdown = 'map' | 'mode' | 'fireteam';

export const FIRETEAM_OPTIONS = {
  all: 'Any status',
  'solo-or-unknown': 'Solo or unknown',
  solo: 'Confirmed solo',
  fireteam: 'With a fireteam',
  unknown: 'Unknown',
} satisfies Record<FireteamFilter, string>;

export type PerformanceFilters = {
  gameMode: GameMode;
  map: string | null;
  fireteam: FireteamFilter;
};

export type MatchTotals = Pick<
  LoadoutComparisonSplit,
  'matchesPlayed' | 'wins' | 'kills' | 'deaths'
>;
export const EMPTY_MATCH_TOTALS: MatchTotals = {
  matchesPlayed: 0,
  wins: 0,
  kills: 0,
  deaths: 0,
};

export function readPerformanceFilters(
  query: URLSearchParams,
): PerformanceFilters {
  const fireteam = query.get('fireteam');
  return {
    gameMode: parseGameMode(query.get('mode')),
    map: query.get('map'),
    fireteam:
      fireteam !== null && Object.hasOwn(FIRETEAM_OPTIONS, fireteam)
        ? (fireteam as FireteamFilter)
        : 'all',
  };
}

export function matchesPerformanceFilters(
  split: Pick<LoadoutComparisonSplit, 'gameMode' | 'map' | 'fireteamContext'>,
  filters: PerformanceFilters,
) {
  return (
    (filters.gameMode === 'allGameModes' ||
      split.gameMode === filters.gameMode) &&
    (filters.map === null || split.map === filters.map) &&
    (filters.fireteam === 'all' ||
      split.fireteamContext === filters.fireteam ||
      (filters.fireteam === 'solo-or-unknown' &&
        (split.fireteamContext === 'solo' ||
          split.fireteamContext === 'unknown')))
  );
}

function addTotals(
  totals: Map<string, MatchTotals>,
  split: LoadoutComparisonSplit,
) {
  const current = totals.get(split.snapshotId) ?? EMPTY_MATCH_TOTALS;
  totals.set(split.snapshotId, {
    matchesPlayed: current.matchesPlayed + split.matchesPlayed,
    wins: current.wins + split.wins,
    kills: current.kills + split.kills,
    deaths: current.deaths + split.deaths,
  });
}

function breakdownKey(
  split: LoadoutComparisonSplit,
  dimension: PerformanceBreakdown,
) {
  if (dimension === 'mode') return split.gameMode ?? '';
  if (dimension === 'fireteam') return split.fireteamContext;
  return split.map;
}

export function summarizeLoadoutPerformance(
  splits: readonly LoadoutComparisonSplit[],
  filters: PerformanceFilters,
  dimension: PerformanceBreakdown,
) {
  const totals = new Map<string, MatchTotals>();
  const groups = new Map<
    string,
    { key: string; matches: number; totals: Map<string, MatchTotals> }
  >();
  const maps = new Set<string>();
  let unknownMatches = 0;

  const anyFireteam: PerformanceFilters = { ...filters, fireteam: 'all' };
  for (const split of splits) {
    maps.add(split.map);
    if (!matchesPerformanceFilters(split, anyFireteam)) continue;
    if (split.fireteamContext === 'unknown')
      unknownMatches += split.matchesPlayed;
    if (!matchesPerformanceFilters(split, filters)) continue;

    addTotals(totals, split);
    const key = breakdownKey(split, dimension);
    const group = groups.get(key) ?? {
      key,
      matches: 0,
      totals: new Map<string, MatchTotals>(),
    };
    group.matches += split.matchesPlayed;
    addTotals(group.totals, split);
    groups.set(key, group);
  }

  return {
    totals,
    unknownMatches,
    maps: [...maps].sort((a, b) => a.localeCompare(b)),
    groups: [...groups.values()].sort(
      (a, b) =>
        b.totals.size - a.totals.size ||
        b.matches - a.matches ||
        a.key.localeCompare(b.key),
    ),
  };
}
