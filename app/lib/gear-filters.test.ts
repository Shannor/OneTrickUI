import { expect, it } from 'vitest';

import {
  type GearFilterChoices,
  applyWeaponFilterChanges,
  buildGearHandoffSearch,
  parseGearFilters,
  validateGearFilters,
  writeGearFilters,
} from './gear-filters';

const choices: GearFilterChoices = {
  kinetic: {
    weaponHashes: new Set(['1001']),
    weaponTypeNames: new Set(['Hand Cannon']),
    frameHashes: new Set(['601']),
  },
  energy: {
    weaponHashes: new Set(['2001']),
    weaponTypeNames: new Set(['Shotgun']),
    frameHashes: new Set(['602']),
  },
  power: {
    weaponHashes: new Set(['3001']),
    weaponTypeNames: new Set(['Grenade Launcher']),
  },
  intrinsicFrameHashes: new Set(['303032099']),
  exoticArmorHashes: new Set(['4001']),
  traitPerkNames: new Set(['Kill Clip']),
  weaponRollKeys: new Set(['rose:123,456']),
};

it('reads a shared Loadouts selection before any facet choices are available', () => {
  const filters = parseGearFilters(
    new URLSearchParams(
      'mode=trials&kinetic=+1009+&energyType=Fusion+Rifle&exotic=4009&perk=Kill+Clip&intrinsicFrame=+303032099+',
    ),
  );

  expect(filters).toEqual({
    kinetic: '1009',
    kineticType: '',
    energy: '',
    energyType: 'Fusion Rifle',
    power: '',
    powerType: '',
    intrinsicFrame: '303032099',
    exoticArmor: '4009',
    traitPerk: 'Kill Clip',
    weaponRoll: '',
  });
});

it('validates gear URL values and prefers valid weapons and rolls over their alternatives', () => {
  const params = new URLSearchParams({
    kinetic: ' 1001 ',
    kineticType: 'Hand Cannon',
    energy: 'unknown',
    energyType: 'Shotgun',
    powerType: 'Hand Cannon',
    intrinsicFrame: '303032099',
    exotic: '4001',
    perk: 'Kill Clip',
    roll: 'rose:123,456',
  });

  expect(validateGearFilters(parseGearFilters(params), choices)).toEqual({
    kinetic: '1001',
    kineticType: '',
    energy: '',
    energyType: 'Shotgun',
    power: '',
    powerType: '',
    intrinsicFrame: '303032099',
    exoticArmor: '4001',
    traitPerk: '',
    weaponRoll: 'rose:123,456',
  });
});

it('allows a trait perk on surfaces that do not support weapon rolls', () => {
  const params = new URLSearchParams({
    perk: 'Kill Clip',
    roll: 'rose:123,456',
  });
  expect(
    validateGearFilters(parseGearFilters(params), {
      ...choices,
      weaponRollKeys: undefined,
    }),
  ).toMatchObject({
    traitPerk: 'Kill Clip',
    weaponRoll: '',
  });
});

it('writes canonical gear parameters and preserves other filters when replacing or clearing gear', () => {
  const params = new URLSearchParams(
    'mode=trials&search=rose&energy=old&exotic=old',
  );
  writeGearFilters(params, {
    kinetic: '1001',
    kineticType: 'Hand Cannon',
    energyType: 'Shotgun',
    power: '3001',
    intrinsicFrame: '303032099',
    exoticArmor: '4001',
    traitPerk: 'Kill Clip',
    weaponRoll: 'rose:123,456',
  });

  expect(params.toString()).toBe(
    'mode=trials&search=rose&kinetic=1001&energyType=Shotgun&power=3001&exotic=4001&intrinsicFrame=303032099&roll=rose%3A123%2C456',
  );
  writeGearFilters(params, {});
  expect(params.toString()).toBe('mode=trials&search=rose');
});

it('ignores malformed hashes and validates a decimal frame against available choices', () => {
  for (const intrinsicFrame of ['Adaptive Frame', '0', '-1', '0x12', '1.5']) {
    expect(
      parseGearFilters(new URLSearchParams({ intrinsicFrame })).intrinsicFrame,
    ).toBe('');
    const params = new URLSearchParams();
    writeGearFilters(params, { intrinsicFrame });
    expect(params.has('intrinsicFrame')).toBe(false);
  }
  const filters = parseGearFilters(new URLSearchParams('intrinsicFrame=123'));
  expect(filters.intrinsicFrame).toBe('123');
  expect(validateGearFilters(filters, choices).intrinsicFrame).toBe('');
});

it('round-trips independent frame selections and validates hashes within their slots', () => {
  const params = new URLSearchParams(
    'kineticType=Hand+Cannon&kineticFrame=601&energyFrame=602&powerFrame=601&intrinsicFrame=303032099',
  );
  const filters = validateGearFilters(parseGearFilters(params), choices);
  expect(filters).toMatchObject({
    kineticFrame: '601',
    energyFrame: '602',
    intrinsicFrame: '',
  });
  expect(filters.powerFrame).toBeUndefined();
  writeGearFilters(params, filters);
  expect(params.toString()).toBe(
    'kineticType=Hand+Cannon&kineticFrame=601&energyFrame=602',
  );
});

it('applies weapon drafts without clearing other facets or an unchanged weapon roll', () => {
  const filters = parseGearFilters(
    new URLSearchParams(
      'kinetic=1001&intrinsicFrame=303032099&exotic=4001&roll=rose%3A123%2C456',
    ),
  );
  const frames = applyWeaponFilterChanges(filters, {
    kineticFrame: '601',
    energyFrame: '602',
  });
  expect(frames).toMatchObject({
    kinetic: '1001',
    kineticFrame: '601',
    energyFrame: '602',
    intrinsicFrame: '',
    exoticArmor: '4001',
    weaponRoll: 'rose:123,456',
  });
  expect(
    applyWeaponFilterChanges(frames, {
      kinetic: '',
      kineticType: 'Hand Cannon',
    }),
  ).toMatchObject({
    kinetic: '',
    kineticType: 'Hand Cannon',
    energyFrame: '602',
    exoticArmor: '4001',
    weaponRoll: '',
  });
});

it('builds cross-surface handoff queries preserving mode and shared gear while dropping rolls and defaults', () => {
  expect(
    buildGearHandoffSearch({
      mode: 'trials',
      gear: {
        kinetic: '1001',
        energyType: 'Shotgun',
        power: '3001',
        exoticArmor: '4001',
        traitPerk: 'Kill Clip',
        intrinsicFrame: '303032099',
        weaponRoll: 'rose:123,456',
      },
    }),
  ).toBe(
    '?mode=trials&kinetic=1001&energyType=Shotgun&power=3001&exotic=4001&intrinsicFrame=303032099&perk=Kill+Clip',
  );

  expect(
    buildGearHandoffSearch({
      mode: 'allGameModes',
      gear: {
        kineticFrame: '601',
        energyFrame: '602',
        intrinsicFrame: '303032099',
      },
    }),
  ).toBe('?kineticFrame=601&energyFrame=602');

  expect(
    buildGearHandoffSearch({
      mode: 'allGameModes',
      gear: { weaponRoll: 'rose:123,456', intrinsicFrame: 'not-a-hash' },
    }),
  ).toBe('');
});

it('preserves valid unmatched shared filters while enforcing hashes, mutual exclusion, and weaponRoll validation', () => {
  const params = new URLSearchParams({
    kinetic: '999888777',
    kineticType: 'Hand Cannon',
    energy: 'invalid',
    energyType: 'Shotgun',
    kineticFrame: '777',
    intrinsicFrame: '303032099',
    exotic: '400999',
    perk: 'Kill Clip',
    roll: 'stale:1,2',
  });

  expect(
    validateGearFilters(parseGearFilters(params), choices, {
      preserveUnmatchedShared: true,
    }),
  ).toEqual({
    kinetic: '999888777',
    kineticType: '',
    energy: '',
    energyType: 'Shotgun',
    power: '',
    powerType: '',
    kineticFrame: '777',
    intrinsicFrame: '',
    exoticArmor: '400999',
    traitPerk: 'Kill Clip',
    weaponRoll: '',
  });

  const withValidRoll = new URLSearchParams({
    exotic: 'not-a-hash',
    perk: 'Kill Clip',
    roll: 'rose:123,456',
  });

  expect(
    validateGearFilters(parseGearFilters(withValidRoll), choices, {
      preserveUnmatchedShared: true,
    }),
  ).toMatchObject({
    exoticArmor: '',
    traitPerk: '',
    weaponRoll: 'rose:123,456',
  });
});
