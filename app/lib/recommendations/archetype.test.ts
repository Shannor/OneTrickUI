import { describe, expect, it } from 'vitest';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import { evaluateArchetype } from './archetype';
import { createEvaluationContext, selectScopedMatches } from './context';
import { summarizeMatches } from './stats';

const adaptive = { hash: 601n, name: 'Adaptive Frame' };
const precision = { hash: 602n, name: 'Precision Frame' };
const aggressive = { hash: 603n, name: 'Aggressive Frame' };
const lightweight = { hash: 604n, name: 'Lightweight Frame' };

const anchor = makeTelemetryWeaponSummary({
  itemHash: 1001n,
  itemTypeDisplayName: 'Hand Cannon',
  intrinsicFrame: adaptive,
});

const snapshots = {
  aggressive: makeTelemetrySnapshotSummary({
    kinetic: anchor,
    energy: makeTelemetryWeaponSummary({
      itemHash: 1002n,
      intrinsicFrame: aggressive,
    }),
    power: makeTelemetryWeaponSummary({
      itemHash: 1003n,
      intrinsicFrame: aggressive,
    }),
  }),
  lightweight: makeTelemetrySnapshotSummary({
    kinetic: { ...anchor, itemHash: 1004n },
    energy: makeTelemetryWeaponSummary({
      itemHash: 1005n,
      intrinsicFrame: lightweight,
    }),
    power: makeTelemetryWeaponSummary({
      itemHash: 1008n,
      name: 'Truth',
      tierType: 6,
      intrinsicFrame: { hash: 605n, name: 'Prototype Trueseeker' },
    }),
  }),
  different: makeTelemetrySnapshotSummary({
    kinetic: { ...anchor, itemHash: 1006n, intrinsicFrame: precision },
    energy: makeTelemetryWeaponSummary({
      itemHash: 1007n,
      intrinsicFrame: adaptive,
    }),
  }),
  adaptiveOnly: makeTelemetrySnapshotSummary({ kinetic: anchor }),
  precisionOnly: makeTelemetrySnapshotSummary({
    kinetic: { ...anchor, itemHash: 1006n, intrinsicFrame: precision },
  }),
  unknown: makeTelemetrySnapshotSummary({
    kinetic: { ...anchor, intrinsicFrame: undefined },
  }),
};

function sample(
  snapshotId: keyof typeof snapshots,
  count: number,
  kills: number,
  won: boolean,
) {
  return Array.from({ length: count }, (_, index) =>
    makeTelemetryMatch({
      activityId: `${snapshotId}-${index}`,
      location: 'Javelin-4',
      snapshotId,
      snapshotConfidence: 'high',
      kills,
      deaths: 10,
      won,
    }),
  );
}

describe('evaluateArchetype', () => {
  it('ranks companion frames by slot and preserves same-map alternatives', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...sample('aggressive', 5, 8, false),
        ...sample('lightweight', 5, 11, true),
        ...sample('different', 3, 20, true),
        ...sample('unknown', 8, 1, false),
      ],
      snapshots: {
        ...snapshots,
        lightweight: {
          ...snapshots.lightweight,
          power: snapshots.aggressive.power,
        },
      },
      weapons: {},
    });

    const insights = evaluateArchetype(ctx, {
      intrinsicFrame: '601',
      kineticType: 'Hand Cannon',
    });

    expect(insights?.pairings).toEqual([
      {
        slot: 'energy',
        frames: [
          expect.objectContaining({ hash: '604', games: 5, kd: 1.1 }),
          expect.objectContaining({ hash: '603', games: 5, kd: 0.8 }),
        ],
      },
      {
        slot: 'power',
        frames: [expect.objectContaining({ hash: '603', games: 10, kd: 0.95 })],
      },
    ]);
    expect(insights?.maps).toEqual([
      expect.objectContaining({
        location: 'Javelin-4',
        gearGames: 10,
        baselineGames: 3,
        baselineKd: 2,
        pivot: expect.objectContaining({
          kind: 'intrinsicFrame',
          id: '602',
          games: 3,
        }),
      }),
    ]);
  });

  it('keeps both comparisons empty when there are too few attributed samples', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...sample('aggressive', 2, 8, false),
        ...sample('different', 1, 20, true),
        ...sample('unknown', 12, 25, true),
      ],
      snapshots,
      weapons: {},
    });

    expect(
      evaluateArchetype(ctx, {
        intrinsicFrame: '601',
        kineticType: 'Hand Cannon',
      }),
    ).toEqual({ pairings: [], maps: [], eligibleMaps: 0 });
  });

  it('tests map pivots in the focused slot while holding the other slot frame fixed', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...sample('aggressive', 5, 8, false),
        ...sample('lightweight', 5, 1, false),
        ...sample('different', 3, 20, true),
      ],
      snapshots: {
        ...snapshots,
        different: {
          ...snapshots.different,
          energy: snapshots.aggressive.energy,
          power: snapshots.aggressive.power,
        },
      },
      weapons: {},
    });

    const insights = evaluateArchetype(ctx, {
      kineticFrame: '601',
      energyFrame: '603',
    });

    expect(insights?.maps).toEqual([
      expect.objectContaining({
        gearGames: 5,
        baselineGames: 3,
        pivot: expect.objectContaining({
          kind: 'intrinsicFrame',
          slot: 'kinetic',
          id: '602',
        }),
      }),
    ]);
  });

  it.each([
    { sharedKills: 0, alternativeKills: 10, recommendsSwap: false },
    { sharedKills: 20, alternativeKills: 30, recommendsSwap: true },
  ])(
    'uses the destination frame sample when both frames were equipped (shared kills: $sharedKills)',
    ({ sharedKills, alternativeKills, recommendsSwap }) => {
      const ctx = createEvaluationContext({
        matches: [
          ...sample('adaptiveOnly', 3, 20, false),
          ...sample('different', 10, sharedKills, false),
          ...sample('precisionOnly', 2, alternativeKills, true),
        ],
        snapshots,
        weapons: {},
      });
      const insights = evaluateArchetype(ctx, { intrinsicFrame: '601' });
      const map = insights?.maps[0];

      expect(map).toMatchObject({
        location: 'Javelin-4',
        gearGames: 13,
        baselineGames: 2,
      });

      if (recommendsSwap) {
        const destination = selectScopedMatches(ctx, { intrinsicFrame: '602' });
        const { games, kd, winPct } = summarizeMatches(destination);
        expect(map?.pivot).toMatchObject({ id: '602', games, kd, winPct });
      } else {
        expect(map?.pivot).toBeUndefined();
      }
    },
  );
});
