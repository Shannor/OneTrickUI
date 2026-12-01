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
  computeLoadoutDifferences,
  formatLoadoutOptionSubtitle,
  getLoadoutIdentityDetails,
  getMergeButtonLoadingText,
  getMergeProgressText,
  resolveMergePair,
} from './merge-loadout-utils';

function makeClassStat(name: string, value: number) {
  return {
    name,
    value,
    description: '',
    icon: '',
    hasIcon: false,
    statCategory: 0,
    aggregationType: 0,
  };
}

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
    [KINETIC_BUCKET]: {
      itemHash: 111n,
      instanceId: '6917529000000000001',
      name: 'Rose',
      details: {
        baseInfo: {
          name: 'Rose',
          itemHash: 111n,
          instanceId: '6917529000000000001',
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any,
    [ENERGY_BUCKET]: {
      itemHash: 222n,
      instanceId: '6917529000000000002',
      name: 'Matador 64',
      details: {
        baseInfo: {
          name: 'Matador 64',
          itemHash: 222n,
          instanceId: '6917529000000000002',
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any,
    [SUBCLASS_BUCKET]: {
      itemHash: 333n,
      instanceId: '333',
      name: 'Solar Hunter',
      details: {
        baseInfo: {
          name: 'Solar Hunter',
          itemHash: 333n,
          instanceId: '333',
          tierType: 2,
          tierTypeName: 'Basic',
        },
        perks: [],
        stats: {},
      },
    } as any,
  };

  if (powerWeaponName) {
    loadout[POWER_BUCKET] = {
      itemHash: 444n,
      instanceId: '6917529000000000004',
      name: powerWeaponName,
      details: {
        baseInfo: {
          name: powerWeaponName,
          itemHash: 444n,
          instanceId: '6917529000000000004',
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any;
  }

  if (exoticArmorName) {
    loadout[HELMET_BUCKET] = {
      itemHash: 555n,
      instanceId: '6917529000000000005',
      name: exoticArmorName,
      details: {
        baseInfo: {
          name: exoticArmorName,
          itemHash: 555n,
          instanceId: '6917529000000000005',
          tierType: 6,
          tierTypeName: 'Exotic',
        },
        perks: [],
        stats: {},
      },
    } as any;
  }

  return {
    userId: 'user-1',
    characterId: 'char-1',
    hash: `hash-${rest.id}`,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    loadout,
    ...rest,
  };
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
        power: makeClassStat('Power', 2020),
        health: makeClassStat('Health', 120),
        weapons: makeClassStat('Weapons', 145),
        super: makeClassStat('Super', 90),
        class: makeClassStat('Class', 110),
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
        health: makeClassStat('Health', 200),
        super: makeClassStat('Super', 95),
        melee: makeClassStat('Melee', 75),
        grenade: makeClassStat('Grenade', 65),
      },
    });
    const removed = createSnapshot({
      id: 'snap-removed',
      name: 'Loadout B',
      exoticArmorName: 'Peacekeepers',
      powerWeaponName: 'Bitter End',
      stats: {
        health: makeClassStat('Health', 200),
        super: makeClassStat('Super', 95),
        melee: makeClassStat('Melee', 75),
        grenade: makeClassStat('Grenade', 70),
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
