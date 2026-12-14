import type { LoadoutComparisonMatch } from '~/api';
import {
  EMPTY_MATCH_TOTALS,
  type MatchTotals,
  type PerformanceFilters,
  matchesPerformanceFilters,
} from '~/lib/loadout-performance';
import { DEFAULT_ROLLING_WINDOW } from '~/lib/metrics';

export type LoadoutTrendPoint = {
  matchNumber: number;
  totals: Map<string, MatchTotals>;
};

export function buildLoadoutTrend(
  matches: readonly LoadoutComparisonMatch[],
  filters: PerformanceFilters,
) {
  const matchesByBuild = new Map<string, LoadoutComparisonMatch[]>();
  for (const match of matches) {
    if (!matchesPerformanceFilters(match, filters)) continue;
    const history = matchesByBuild.get(match.snapshotId) ?? [];
    history.push(match);
    matchesByBuild.set(match.snapshotId, history);
  }

  const points: LoadoutTrendPoint[] = [];
  const matchCounts = new Map<string, number>();
  for (const [snapshotId, history] of matchesByBuild) {
    matchCounts.set(snapshotId, history.length);
    history.forEach((_, index) => {
      const window = history.slice(
        Math.max(0, index + 1 - DEFAULT_ROLLING_WINDOW),
        index + 1,
      );
      const totals = window.reduce<MatchTotals>(
        (total, match) => ({
          matchesPlayed: total.matchesPlayed + 1,
          kills: total.kills + match.kills,
          deaths: total.deaths + match.deaths,
          wins: total.wins + Number(match.won),
        }),
        EMPTY_MATCH_TOTALS,
      );
      const point = (points[index] ??= {
        matchNumber: index + 1,
        totals: new Map(),
      });
      point.totals.set(snapshotId, totals);
    });
  }
  return { points, matchCounts };
}
