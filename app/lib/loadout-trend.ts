import type { LoadoutComparisonDay } from '~/api';
import {
  EMPTY_MATCH_TOTALS,
  type MatchTotals,
  type PerformanceFilters,
  matchesPerformanceFilters,
} from '~/lib/loadout-performance';

export const TREND_WINDOW_DAYS = 7;
export const UTC_DAY_MS = 24 * 60 * 60 * 1000;

export type LoadoutTrendPoint = {
  time: number;
  totals: ReadonlyMap<string, MatchTotals>;
};

function accumulateTotals(
  totals: Map<string, MatchTotals>,
  id: string,
  value: MatchTotals,
  direction: 1 | -1 = 1,
) {
  const previous = totals.get(id) ?? EMPTY_MATCH_TOTALS;
  const matchesPlayed =
    previous.matchesPlayed + direction * value.matchesPlayed;

  if (matchesPlayed === 0) {
    totals.delete(id);
    return;
  }
  totals.set(id, {
    matchesPlayed,
    wins: previous.wins + direction * value.wins,
    kills: previous.kills + direction * value.kills,
    deaths: previous.deaths + direction * value.deaths,
  });
}

export function buildLoadoutTrend(
  dailySplits: readonly LoadoutComparisonDay[],
  filters: PerformanceFilters,
): LoadoutTrendPoint[] {
  const totalsByDay = new Map<number, Map<string, MatchTotals>>();

  for (const { day, split } of dailySplits) {
    const time = day.getTime();
    if (!Number.isFinite(time) || !matchesPerformanceFilters(split, filters))
      continue;
    const dayTotals = totalsByDay.get(time) ?? new Map<string, MatchTotals>();
    accumulateTotals(dayTotals, split.snapshotId, split);
    totalsByDay.set(time, dayTotals);
  }

  const days = [...totalsByDay.keys()].sort((a, b) => a - b);
  if (!days.length) return [];

  const windowMs = TREND_WINDOW_DAYS * UTC_DAY_MS;
  const latest = days[days.length - 1];
  const timeline = new Set(days);
  for (const day of days) {
    if (day + windowMs < latest) timeline.add(day + windowMs);
  }

  const rolling = new Map<string, MatchTotals>();
  let oldest = 0;
  return [...timeline]
    .sort((a, b) => a - b)
    .map((time) => {
      while (oldest < days.length && days[oldest] <= time - windowMs) {
        totalsByDay
          .get(days[oldest])
          ?.forEach((value, id) => accumulateTotals(rolling, id, value, -1));
        oldest += 1;
      }
      totalsByDay
        .get(time)
        ?.forEach((value, id) => accumulateTotals(rolling, id, value));
      return { time, totals: new Map(rolling) };
    });
}
