import type { LoadoutComparisonMatch } from '~/api';
import { calculateRatio } from '~/calculations/precision';
import {
  EMPTY_MATCH_TOTALS,
  type MatchTotals,
  type PerformanceFilters,
  matchesPerformanceFilters,
} from '~/lib/loadout-performance';
import { EVEN_KD_TARGET } from '~/lib/metrics';

export const LOADOUT_MATCH_BLOCK_SIZE = 5;

const HIGH_KD = 1.5;

export type LoadoutMatchHistories = ReadonlyMap<
  string,
  readonly LoadoutComparisonMatch[]
>;

export type LoadoutMatchBlock = {
  firstMatch: number;
  lastMatch: number;
  totals: Map<string, MatchTotals>;
};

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

export function buildLoadoutMatchBlocks(histories: LoadoutMatchHistories) {
  const blocks: LoadoutMatchBlock[] = [];
  for (const [snapshotId, history] of histories) {
    for (
      let start = 0;
      start < history.length;
      start += LOADOUT_MATCH_BLOCK_SIZE
    ) {
      const index = start / LOADOUT_MATCH_BLOCK_SIZE;
      const matches = history.slice(start, start + LOADOUT_MATCH_BLOCK_SIZE);
      const block = (blocks[index] ??= {
        firstMatch: start + 1,
        lastMatch: start + matches.length,
        totals: new Map(),
      });
      block.lastMatch = Math.max(block.lastMatch, start + matches.length);
      const totals = matches.reduce<MatchTotals>(
        (total, match) => ({
          matchesPlayed: total.matchesPlayed + 1,
          wins: total.wins + Number(match.won),
          kills: total.kills + match.kills,
          deaths: total.deaths + match.deaths,
        }),
        EMPTY_MATCH_TOTALS,
      );
      block.totals.set(snapshotId, totals);
    }
  }
  return blocks;
}
