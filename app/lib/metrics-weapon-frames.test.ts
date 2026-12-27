import { expect, it } from 'vitest';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import { deriveWeaponTypeFrames } from './metrics-weapon-frames';

const aggressive = { hash: 601n, name: 'Aggressive Frame' };
const crimils = makeTelemetryWeaponSummary({
  name: "Crimil's Dagger",
  itemHash: 1001n,
  itemTypeDisplayName: 'Hand Cannon',
  intrinsicFrame: aggressive,
});
const mos = makeTelemetryWeaponSummary({
  name: 'Mos Athanor IV',
  itemHash: 1002n,
  itemTypeDisplayName: 'Hand Cannon',
  intrinsicFrame: { ...aggressive, hash: 602n },
});
const rocket = makeTelemetryWeaponSummary({
  name: 'Folded Root',
  itemHash: 2001n,
  itemTypeDisplayName: 'Rocket Launcher',
  intrinsicFrame: aggressive,
});
const shotgun = makeTelemetryWeaponSummary({
  name: 'Matador 64',
  itemHash: 3001n,
  itemTypeDisplayName: 'Shotgun',
});

function matchesFor(snapshotId: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeTelemetryMatch({
      activityId: `${snapshotId}-${index}`,
      snapshotId,
      snapshotConfidence: 'high',
      won: true,
      kills: 15,
      deaths: 10,
    }),
  );
}

it('groups frames within their weapon type, counts each match once, and retains gun and pairing attribution', () => {
  const snapshots = {
    double: makeTelemetrySnapshotSummary({
      kinetic: crimils,
      energy: mos,
      power: rocket,
    }),
    variant: makeTelemetrySnapshotSummary({
      kinetic: { ...crimils, itemHash: 1003n },
      energy: shotgun,
    }),
    exotic: makeTelemetrySnapshotSummary({
      kinetic: {
        ...crimils,
        name: 'Ace of Spades',
        itemHash: 1004n,
        tierType: 6,
        intrinsicFrame: { hash: 605n, name: 'Memento Mori' },
      },
    }),
  };

  const types = deriveWeaponTypeFrames(
    [
      ...matchesFor('double', 5),
      ...matchesFor('variant', 2),
      ...matchesFor('exotic', 1),
    ],
    snapshots,
    {},
  );

  expect(types.find(({ name }) => name === 'Hand Cannon')).toMatchObject({
    games: 8,
    frameGames: 7,
    frames: [
      {
        name: 'Aggressive Frame',
        games: 7,
        wins: 7,
        kd: 1.5,
        guns: [
          { name: "Crimil's Dagger", itemHash: '1001', slot: 'kinetic', games: 5 },
          { name: 'Mos Athanor IV', itemHash: '1002', slot: 'energy', games: 5 },
          { name: "Crimil's Dagger", itemHash: '1003', slot: 'kinetic', games: 2 },
        ],
        pairings: [{ name: 'Folded Root', slot: 'power', games: 5 }],
      },
    ],
  });
  expect(types.find(({ name }) => name === 'Rocket Launcher')).toMatchObject({
    games: 5,
    frames: [
      {
        name: 'Aggressive Frame',
        games: 5,
        guns: [{ name: 'Folded Root', slot: 'power', games: 5 }],
        pairings: [
          { name: "Crimil's Dagger", slot: 'kinetic', games: 5 },
          { name: 'Mos Athanor IV', slot: 'energy', games: 5 },
        ],
      },
    ],
  });
  expect(types.find(({ name }) => name === 'Shotgun')).toMatchObject({
    games: 2,
    frameGames: 0,
    frames: [],
  });
});
