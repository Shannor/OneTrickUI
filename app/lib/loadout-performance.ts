import type { GameMode, LoadoutComparisonSplit } from '~/api';
import { parseGameMode } from '~/lib/query-params';

export type FireteamFilter = 'all' | 'solo' | 'fireteam';
export type PerformanceBreakdown = 'map' | 'mode' | 'fireteam';

export const FIRETEAM_OPTIONS = {
  all: 'Any status',
  solo: 'Solo',
  fireteam: 'With a fireteam',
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

export type LoadoutBreakdownGroup = {
  key: string;
  matches: number;
  totals: Map<string, MatchTotals>;
};
export const EMPTY_MATCH_TOTALS: MatchTotals = {
  matchesPlayed: 0,
  wins: 0,
  kills: 0,
  deaths: 0,
};

export function readPerformanceFilters(
  query: URLSearchParams,
): PerformanceFilters {
  const fireteamValue = query.get('fireteam');
  let fireteam: FireteamFilter = 'all';
  switch (fireteamValue) {
    case 'fireteam':
      fireteam = 'fireteam';
      break;
    case 'solo':
    case 'unknown':
    case 'solo-or-unknown':
      fireteam = 'solo';
      break;
  }
  return {
    gameMode: parseGameMode(query.get('mode')),
    map: query.get('map'),
    fireteam,
  };
}

function comparisonFireteam(
  fireteam: LoadoutComparisonSplit['fireteamContext'],
) {
  return fireteam === 'fireteam' ? 'fireteam' : 'solo';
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
      comparisonFireteam(split.fireteamContext) === filters.fireteam)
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
  if (dimension === 'fireteam')
    return comparisonFireteam(split.fireteamContext);
  return split.map;
}

export function summarizeLoadoutPerformance(
  splits: readonly LoadoutComparisonSplit[],
  filters: PerformanceFilters,
  dimension: PerformanceBreakdown,
) {
  const totals = new Map<string, MatchTotals>();
  const groups = new Map<string, LoadoutBreakdownGroup>();
  const maps = new Set<string>();
  for (const split of splits) {
    maps.add(split.map);
    if (split.matchesPlayed <= 0 || !matchesPerformanceFilters(split, filters))
      continue;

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
    maps: [...maps].sort((a, b) => a.localeCompare(b)),
    groups: [...groups.values()]
      .map((group) => ({
        ...group,
        smallestSample: Math.min(
          ...Array.from(
            group.totals.values(),
            ({ matchesPlayed }) => matchesPlayed,
          ),
        ),
      }))
      .sort(
        (a, b) =>
          b.totals.size - a.totals.size ||
          b.smallestSample - a.smallestSample ||
          b.matches - a.matches ||
          a.key.localeCompare(b.key),
      ),
  };
}
