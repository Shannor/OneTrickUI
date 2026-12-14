import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonSplit } from '~/api';

import { summarizeLoadoutPerformance } from './loadout-performance';

function split(
  map: string,
  snapshotId: string,
  matchesPlayed: number,
): LoadoutComparisonSplit {
  return {
    snapshotId,
    map,
    gameMode: 'competitive',
    fireteamContext: 'solo',
    matchesPlayed,
    wins: 0,
    kills: 0,
    deaths: 0,
  };
}

describe('summarizeLoadoutPerformance', () => {
  it('sorts by build coverage, then by the smallest sample within a group', () => {
    const { groups } = summarizeLoadoutPerformance(
      [
        split('Midtown', 'one', 30),
        split('Midtown', 'two', 1),
        split('Midtown', 'three', 3),
        split('Cirrus Plaza', 'one', 3),
        split('Cirrus Plaza', 'two', 3),
        split('Cirrus Plaza', 'three', 2),
        split('Radiant Cliffs', 'one', 20),
        split('Radiant Cliffs', 'three', 20),
        split('The Burnout', 'one', 40),
        split('The Burnout', 'two', 0),
      ],
      { gameMode: 'competitive', map: null, fireteam: 'solo' },
      'map',
    );

    expect(groups.map(({ key, totals }) => [key, totals.size])).toEqual([
      ['Cirrus Plaza', 3],
      ['Midtown', 3],
      ['Radiant Cliffs', 2],
      ['The Burnout', 1],
    ]);
  });
});
