import { describe, expect, it } from 'vitest';

import {
  addKillSample,
  addMatchToAccumulator,
  classifyModeBucket,
  compareByGamesThenName,
  compareByKdThenWinPct,
  compareByWinPctKdGamesKey,
  compareByWinPctThenKd,
  computeCritKillPct,
  computeNullableDelta,
  createAccumulator,
  createKillAccumulator,
  orderModesForBucket,
  poolAccumulators,
  poolKillAccumulators,
  roundTwoDecimals,
  summarizeAccumulator,
  summarizeKillStats,
  summarizeMatches,
} from './stats';

describe('recommendations/stats', () => {
  it('accumulates, pools, and summarizes match performance including zero-death ratios', () => {
    const first = createAccumulator();
    addMatchToAccumulator(first, {
      kills: 10,
      deaths: 5,
      assists: 4,
      won: true,
    });
    addMatchToAccumulator(first, {
      kills: 6,
      deaths: 0,
      assists: 2,
      won: true,
    });

    const second = createAccumulator();
    addMatchToAccumulator(second, {
      kills: 4,
      deaths: 5,
      assists: 4,
      won: false,
    });

    expect(summarizeAccumulator(first)).toEqual({
      games: 2,
      wins: 2,
      losses: 0,
      kills: 16,
      deaths: 5,
      assists: 6,
      winPct: 100,
      kd: 3.2,
      kda: 4.4,
    });

    expect(poolAccumulators([first, second])).toEqual({
      games: 3,
      wins: 2,
      losses: 1,
      kills: 20,
      deaths: 10,
      assists: 10,
      winPct: 67,
      kd: 2,
      kda: 3,
    });

    expect(summarizeMatches([])).toEqual({
      games: 0,
      wins: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      winPct: 0,
      kd: 0,
      kda: 0,
    });
  });

  it('tracks weapon and clamped precision kills and orders modes by bucket', () => {
    const threeAcc = createKillAccumulator();
    addKillSample(
      threeAcc,
      {
        kills: 8,
        deaths: 4,
        assists: 2,
        won: true,
        estimatedGameMode: 'competitive',
      },
      6,
      10,
    );
    addKillSample(
      threeAcc,
      {
        kills: 6,
        deaths: 6,
        assists: 1,
        won: false,
        estimatedGameMode: 'trials',
      },
      4,
      2,
    );

    const sixAcc = createKillAccumulator();
    addKillSample(
      sixAcc,
      {
        kills: 12,
        deaths: 6,
        assists: 5,
        won: true,
        estimatedGameMode: 'ironBanner',
      },
      0,
      5,
    );

    expect(summarizeKillStats(threeAcc, 'threeVsThree')).toMatchObject({
      games: 2,
      weaponKills: 10,
      precisionKills: 8,
      critKillPct: 80,
      modes: ['trials', 'competitive'],
    });
    expect(summarizeKillStats(sixAcc, 'sixVsSix')).toMatchObject({
      games: 1,
      weaponKills: 0,
      precisionKills: 0,
      critKillPct: null,
      modes: ['ironBanner'],
    });

    const pooled = poolKillAccumulators([threeAcc, sixAcc]);
    expect(pooled.modes).toEqual(['trials', 'competitive', 'ironBanner']);
    expect(pooled.critKillPct).toBe(80);
  });

  it('classifies mode buckets and computes deterministic rounding and nullable deltas', () => {
    expect(classifyModeBucket('trials')).toBe('threeVsThree');
    expect(classifyModeBucket('competitive')).toBe('threeVsThree');
    expect(classifyModeBucket('quickplay')).toBe('sixVsSix');
    expect(classifyModeBucket('ironBanner')).toBe('sixVsSix');
    expect(classifyModeBucket('allGameModes')).toBeUndefined();
    expect(classifyModeBucket(undefined)).toBeUndefined();

    expect(
      orderModesForBucket(
        new Set(['ironBanner', 'trials', 'quickplay', 'competitive']),
      ),
    ).toEqual(['trials', 'competitive', 'quickplay', 'ironBanner']);

    expect(roundTwoDecimals(-0.001)).toBe(0);
    expect(roundTwoDecimals(1.236)).toBe(1.24);
    expect(computeNullableDelta(60, 45)).toBe(15);
    expect(computeNullableDelta(null, 45)).toBeNull();
    expect(computeNullableDelta(60, null)).toBeNull();
    expect(computeCritKillPct(3, 4)).toBe(75);
    expect(computeCritKillPct(10, 4)).toBe(100);
    expect(computeCritKillPct(2, 0)).toBeNull();
  });

  it('applies deterministic tie-breakers across all ranking comparators', () => {
    const items = [
      { name: 'Bravo', key: 'b', winPct: 60, kd: 1.5, games: 5 },
      { name: 'Alpha', key: 'a', winPct: 60, kd: 1.5, games: 5 },
      { name: 'Charlie', key: 'c', winPct: 60, kd: 1.8, games: 4 },
      { name: 'Delta', key: 'd', winPct: 70, kd: 1.2, games: 6 },
    ];

    expect([...items].sort(compareByWinPctThenKd).map((i) => i.name)).toEqual([
      'Delta',
      'Charlie',
      'Alpha',
      'Bravo',
    ]);
    expect([...items].sort(compareByKdThenWinPct).map((i) => i.name)).toEqual([
      'Charlie',
      'Alpha',
      'Bravo',
      'Delta',
    ]);
    expect(
      [...items].sort(compareByWinPctKdGamesKey).map((i) => i.key),
    ).toEqual(['d', 'c', 'a', 'b']);
    expect([...items].sort(compareByGamesThenName).map((i) => i.name)).toEqual([
      'Delta',
      'Alpha',
      'Bravo',
      'Charlie',
    ]);
  });
});
