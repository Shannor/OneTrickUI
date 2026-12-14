import type { LoadoutComparisonMatch } from '~/api';
import { calculateRatio } from '~/calculations/precision';
import {
  type PerformanceFilters,
  matchesPerformanceFilters,
} from '~/lib/loadout-performance';
import { EVEN_KD_TARGET } from '~/lib/metrics';

const HIGH_KD = 1.5;

export type LoadoutMatchHistories = ReadonlyMap<
  string,
  readonly LoadoutComparisonMatch[]
>;

export function filterLoadoutMatchHistories(
  matches: readonly LoadoutComparisonMatch[],
  filters: PerformanceFilters,
): LoadoutMatchHistories {
  const histories = new Map<string, LoadoutComparisonMatch[]>();
  for (const match of matches) {
    if (!matchesPerformanceFilters(match, filters)) continue;
    const history = histories.get(match.snapshotId) ?? [];
    history.push(match);
    histories.set(match.snapshotId, history);
  }
  return histories;
}

export function summarizeLoadoutKD(history: readonly LoadoutComparisonMatch[]) {
  const bands = { belowEven: 0, evenToHigh: 0, high: 0 };
  for (const { kills, deaths } of history) {
    const kd = calculateRatio(kills, deaths);
    if (kd < EVEN_KD_TARGET) {
      bands.belowEven += 1;
    } else if (kd < HIGH_KD) {
      bands.evenToHigh += 1;
    } else {
      bands.high += 1;
    }
  }
  return bands;
}
