import { describe, expect, it } from 'vitest';
import type { CharacterSnapshot } from '~/api';
import {
  ENERGY_BUCKET,
  HELMET_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';
import {
  makeBaseItemInfo,
  makeClassStat,
  makeItemProperties,
  makeItemSnapshot,
  makeSnapshot,
} from '~/test/loadout-fixtures';

import {
  computeLoadoutDifferences,
  formatLoadoutOptionSubtitle,
  getLoadoutIdentityDetails,
  getMergeButtonLoadingText,
  getMergeProgressText,
  resolveMergePair,
} from './merge-loadout-utils';

function createSnapshot(
  overrides: Partial<CharacterSnapshot> & {
    id: string;
    name: string;
    exoticArmorName?: string;
    powerWeaponName?: string;
  },
): CharacterSnapshot {
  const { exoticArmorName, powerWeaponName, ...rest } = overrides;

  const loadout: CharacterSnapshot['loadout'] = {
    [KINETIC_BUCKET]: makeItemSnapshot({
      itemHash: 111n,
      instanceId: '6917529000000000001',
      bucketHash: BigInt(KINETIC_BUCKET),
      name: 'Rose',
    }),
    [ENERGY_BUCKET]: makeItemSnapshot({
      itemHash: 222n,
      instanceId: '6917529000000000002',
      bucketHash: BigInt(ENERGY_BUCKET),
      name: 'Matador 64',
    }),
    [SUBCLASS_BUCKET]: makeItemSnapshot({
      itemHash: 333n,
      instanceId: '333',
      bucketHash: BigInt(SUBCLASS_BUCKET),
      name: 'Solar Hunter',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Solar Hunter',
          itemHash: 333n,
          instanceId: '333',
          bucketHash: BigInt(SUBCLASS_BUCKET),
          tierType: 2,
          tierTypeName: 'Basic',
        }),
      }),
    }),
  };

  if (powerWeaponName) {
    loadout[POWER_BUCKET] = makeItemSnapshot({
      itemHash: 444n,
      instanceId: '6917529000000000004',
      bucketHash: BigInt(POWER_BUCKET),
      name: powerWeaponName,
    });
  }

  if (exoticArmorName) {
    loadout[HELMET_BUCKET] = makeItemSnapshot({
      itemHash: 555n,
      instanceId: '6917529000000000005',
      bucketHash: BigInt(HELMET_BUCKET),
      name: exoticArmorName,
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: exoticArmorName,
          itemHash: 555n,
          instanceId: '6917529000000000005',
          bucketHash: BigInt(HELMET_BUCKET),
          tierType: 6,
          tierTypeName: 'Exotic',
        }),
      }),
    });
  }

  return makeSnapshot({
    hash: `hash-${rest.id}`,
    loadout,
    ...rest,
  });
}

describe('merge-loadout-utils', () => {
  it('extracts key gear, armor set bonuses, and top non-Power stats', () => {
    const snapshot = createSnapshot({
      id: 'snap-1',
      name: 'Trials Solar',
      exoticArmorName: 'Wormhusk Crown',
      powerWeaponName: 'Cataphract GL3',
      armorSetBonuses: [
        {
          setHash: 10n,
          setName: 'Iron Forerunner',
          activeCount: 2,
          activePerks: [],
        },
      ],
      stats: {
        power: makeClassStat({ name: 'Power', value: 2020 }),
        health: makeClassStat({ name: 'Health', value: 120 }),
        weapons: makeClassStat({ name: 'Weapons', value: 145 }),
        super: makeClassStat({ name: 'Super', value: 90 }),
        class: makeClassStat({ name: 'Class', value: 110 }),
      },
    });

    const details = getLoadoutIdentityDetails(snapshot);

    expect(details).toEqual({
      name: 'Trials Solar',
      subclass: 'Solar Hunter',
      kinetic: 'Rose',
      energy: 'Matador 64',
      power: 'Cataphract GL3',
      exoticArmor: 'Wormhusk Crown',
      armorSetBonuses: ['2pc Iron Forerunner'],
      topStats: [
        { stat: 'Weapons', value: 145 },
        { stat: 'Health', value: 120 },
        { stat: 'Class', value: 110 },
      ],
    });
  });

  it('formats distinguishing option subtitle using exotic armor, power weapon, and set bonus', () => {
    const snapshot = createSnapshot({
      id: 'snap-1',
      name: 'Solar Loadout',
      exoticArmorName: 'St0mp-EE5',
      powerWeaponName: 'Hammerhead',
      armorSetBonuses: [
        {
          setHash: 10n,
          setName: 'Bushido',
          activeCount: 4,
          activePerks: [],
        },
      ],
    });

    expect(formatLoadoutOptionSubtitle(snapshot)).toBe(
      'St0mp-EE5 · Hammerhead · 4pc Bushido',
    );
  });

  it('falls back to weapons and subclass when distinguishing gear is absent', () => {
    const snapshot = createSnapshot({
      id: 'snap-minimal',
      name: 'Minimal Solar',
    });

    expect(formatLoadoutOptionSubtitle(snapshot)).toBe(
      'Rose + Matador 64 · Solar Hunter',
    );
  });

  it('resolves kept and removed snapshots for default and swapped directions', () => {
    const starting = createSnapshot({ id: 'snap-a', name: 'Loadout A' });
    const selected = createSnapshot({ id: 'snap-b', name: 'Loadout B' });

    expect(resolveMergePair(starting, selected, 'keep')).toEqual({
      keptSnapshot: starting,
      removedSnapshot: selected,
    });

    expect(resolveMergePair(starting, selected, 'remove')).toEqual({
      keptSnapshot: selected,
      removedSnapshot: starting,
    });
  });

  it('returns appropriate progress and loading text for fetcher states', () => {
    expect(getMergeProgressText('submitting')).toContain('across all sessions');
    expect(getMergeProgressText('loading')).toBe(
      'Refreshing session loadouts...',
    );
    expect(getMergeButtonLoadingText('submitting')).toBe('Merging...');
    expect(getMergeButtonLoadingText('loading')).toBe('Refreshing...');
  });

  it('computes gear, set bonus, and all non-Power class stat differences between two snapshots', () => {
    const kept = createSnapshot({
      id: 'snap-kept',
      name: 'Loadout A',
      exoticArmorName: 'Peacekeepers',
      powerWeaponName: 'Legend of Acrius',
      stats: {
        health: makeClassStat({ name: 'Health', value: 200 }),
        super: makeClassStat({ name: 'Super', value: 95 }),
        melee: makeClassStat({ name: 'Melee', value: 75 }),
        grenade: makeClassStat({ name: 'Grenade', value: 65 }),
      },
    });
    const removed = createSnapshot({
      id: 'snap-removed',
      name: 'Loadout B',
      exoticArmorName: 'Peacekeepers',
      powerWeaponName: 'Bitter End',
      stats: {
        health: makeClassStat({ name: 'Health', value: 200 }),
        super: makeClassStat({ name: 'Super', value: 95 }),
        melee: makeClassStat({ name: 'Melee', value: 75 }),
        grenade: makeClassStat({ name: 'Grenade', value: 70 }),
      },
    });

    const diffs = computeLoadoutDifferences(kept, removed);

    expect(diffs).toEqual([
      {
        id: 'power-weapon',
        label: 'Power Weapon',
        keptValue: 'Legend of Acrius',
        removedValue: 'Bitter End',
      },
      {
        id: 'stat-grenade',
        label: 'Grenade',
        keptValue: '65',
        removedValue: '70',
        isNumeric: true,
        deltaFromKept: 5,
      },
    ]);

    expect(formatLoadoutOptionSubtitle(removed, kept)).toBe(
      'Power Weapon: Bitter End · Grenade 70 (+5)',
    );
  });
});
