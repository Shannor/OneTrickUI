import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonDay, LoadoutComparisonSplit } from '~/api';
import type { PerformanceFilters } from '~/lib/loadout-performance';

import { buildLoadoutTrend } from './loadout-trend';

const filters: PerformanceFilters = {
  gameMode: 'competitive',
  map: 'Midtown',
  fireteam: 'solo',
};

function day(
  date: string,
  snapshotId: string,
  split: Partial<LoadoutComparisonSplit> = {},
): LoadoutComparisonDay {
  return {
    day: new Date(`${date}T00:00:00Z`),
    split: {
      snapshotId,
      map: 'Midtown',
      gameMode: 'competitive',
      fireteamContext: 'solo',
      matchesPlayed: 1,
      kills: 2,
      deaths: 1,
      wins: 1,
      ...split,
    },
  };
}

describe('buildLoadoutTrend', () => {
  it('combines matches within the same seven-day window and applies all shared filters', () => {
    const points = buildLoadoutTrend(
      [
        day('2026-11-07', 'first', {
          matchesPlayed: 2,
          kills: 18,
          deaths: 10,
          wins: 1,
        }),
        day('2026-11-07', 'second', { kills: 12, deaths: 5 }),
        day('2026-11-01', 'first', { kills: 12, deaths: 5 }),
        day('2026-11-03', 'first', { map: 'Wormhaven' }),
        day('2026-11-04', 'first', { gameMode: 'quickplay' }),
        day('2026-11-05', 'first', { fireteamContext: 'unknown' }),
      ],
      filters,
    );

    expect(
      points.map(({ time }) => new Date(time).toISOString().slice(0, 10)),
    ).toEqual(['2026-11-01', '2026-11-07']);
    expect(points[0].totals.has('second')).toBe(false);
    expect(points[1].totals.get('first')).toEqual({
      matchesPlayed: 3,
      kills: 30,
      deaths: 15,
      wins: 2,
    });
    expect(points[1].totals.get('second')).toEqual({
      matchesPlayed: 1,
      kills: 12,
      deaths: 5,
      wins: 1,
    });
  });

  it('expires old matches and inserts a gap when neither build has recent matches', () => {
    const points = buildLoadoutTrend(
      [day('2026-11-01', 'first'), day('2026-11-16', 'second')],
      filters,
    );

    expect(
      points.map(({ time, totals }) => [
        new Date(time).toISOString().slice(0, 10),
        [...totals.keys()],
      ]),
    ).toEqual([
      ['2026-11-01', ['first']],
      ['2026-11-08', []],
      ['2026-11-16', ['second']],
    ]);
    expect(
      buildLoadoutTrend([day('2026-11-01', 'first')], {
        ...filters,
        fireteam: 'fireteam',
      }),
    ).toEqual([]);
  });
});
