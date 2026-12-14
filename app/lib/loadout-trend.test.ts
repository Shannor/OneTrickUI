import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonMatch } from '~/api';
import type { PerformanceFilters } from '~/lib/loadout-performance';

import { buildLoadoutTrend } from './loadout-trend';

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

describe('buildLoadoutTrend', () => {
  it('aligns separate histories after applying every shared filter', () => {
    const { points, matchCounts } = buildLoadoutTrend(
      [
        match('earlier', { kills: 12, deaths: 5 }),
        match('earlier', { map: 'Wormhaven' }),
        match('earlier', { gameMode: 'quickplay' }),
        match('earlier', { fireteamContext: 'fireteam' }),
        match('earlier', {
          fireteamContext: 'unknown',
          kills: 18,
          deaths: 10,
          won: false,
        }),
        match('later', { kills: 4, deaths: 10 }),
      ],
      filters,
    );

    expect(points.map(({ matchNumber }) => matchNumber)).toEqual([1, 2]);
    expect([...matchCounts]).toEqual([
      ['earlier', 2],
      ['later', 1],
    ]);
    expect(points[0].totals.get('earlier')).toEqual({
      matchesPlayed: 1,
      kills: 12,
      deaths: 5,
      wins: 1,
    });
    expect(points[0].totals.get('later')).toEqual({
      matchesPlayed: 1,
      kills: 4,
      deaths: 10,
      wins: 1,
    });
    expect(points[1].totals.get('earlier')).toEqual({
      matchesPlayed: 2,
      kills: 30,
      deaths: 15,
      wins: 1,
    });
    expect(points[1].totals.has('later')).toBe(false);
  });

  it('uses the latest five matching games and returns no points for an empty selection', () => {
    const matches = [
      match('one', { kills: 20, deaths: 11, won: false }),
      ...Array.from({ length: 4 }, () => match('one')),
      match('one', { kills: 7, deaths: 4 }),
    ];
    const { points } = buildLoadoutTrend(matches, filters);

    expect(points[4].totals.get('one')).toEqual({
      matchesPlayed: 5,
      kills: 28,
      deaths: 15,
      wins: 4,
    });
    expect(points[5].totals.get('one')).toEqual({
      matchesPlayed: 5,
      kills: 15,
      deaths: 8,
      wins: 5,
    });
    expect(
      buildLoadoutTrend(matches, { ...filters, fireteam: 'fireteam' }).points,
    ).toEqual([]);
  });
});
