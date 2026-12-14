import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonMatch } from '~/api';
import type { PerformanceFilters } from '~/lib/loadout-performance';

import {
  buildLoadoutMatchBlocks,
  filterLoadoutMatchHistories,
  summarizeLoadoutKD,
} from './loadout-match-history';

const filters: PerformanceFilters = {
  gameMode: 'competitive',
  map: 'Midtown',
  fireteam: 'solo',
};

function match(
  snapshotId: string,
  overrides: Partial<LoadoutComparisonMatch> = {},
): LoadoutComparisonMatch {
  return {
    snapshotId,
    map: 'Midtown',
    gameMode: 'competitive',
    fireteamContext: 'solo',
    kills: 2,
    deaths: 1,
    won: true,
    ...overrides,
  };
}

describe('loadout match histories', () => {
  it('keeps each build’s match order after applying the shared filters', () => {
    const first = match('earlier', { kills: 12, deaths: 5 });
    const second = match('earlier', { fireteamContext: 'unknown', kills: 18 });
    const later = match('later');
    const matches = [
      first,
      match('earlier', { map: 'Wormhaven' }),
      later,
      match('earlier', { gameMode: 'quickplay' }),
      match('earlier', { fireteamContext: 'fireteam' }),
      second,
    ];

    expect([...filterLoadoutMatchHistories(matches, filters)]).toEqual([
      ['earlier', [first, second]],
      ['later', [later]],
    ]);
  });

  it('counts games in their per-match K/D band, including exact boundaries and no deaths', () => {
    const scorelines = [
      match('one', { kills: 5, deaths: 6 }),
      match('one', { kills: 5, deaths: 5 }),
      match('one', { kills: 29, deaths: 20 }),
      match('one', { kills: 3, deaths: 2 }),
      match('one', { kills: 3, deaths: 0 }),
    ];
    expect(summarizeLoadoutKD(scorelines)).toEqual({
      belowEven: 1,
      evenToHigh: 2,
      high: 2,
    });
  });

  it('pools non-overlapping blocks and keeps exact counts for short and missing blocks', () => {
    const history = filterLoadoutMatchHistories(
      [
        match('two', { kills: 8, deaths: 9, won: false }),
        ...Array.from({ length: 5 }, () => match('one')),
        match('one', { kills: 7, deaths: 4, won: false }),
        match('one', { kills: 4, deaths: 3 }),
      ],
      filters,
    );
    const [first, second] = buildLoadoutMatchBlocks(history);

    expect(first).toMatchObject({ firstMatch: 1, lastMatch: 5 });
    expect(first.totals.get('one')).toEqual({
      matchesPlayed: 5,
      kills: 10,
      deaths: 5,
      wins: 5,
    });
    expect(first.totals.get('two')?.matchesPlayed).toBe(1);
    expect(second).toMatchObject({ firstMatch: 6, lastMatch: 7 });
    expect(second.totals.get('one')).toEqual({
      matchesPlayed: 2,
      kills: 11,
      deaths: 7,
      wins: 1,
    });
    expect(second.totals.has('two')).toBe(false);
    expect(buildLoadoutMatchBlocks(new Map())).toEqual([]);
  });
});
