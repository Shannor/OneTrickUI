import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonMatch } from '~/api';
import type { PerformanceFilters } from '~/lib/loadout-performance';

import {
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
});
