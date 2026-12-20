import { expect, it } from 'vitest';

import {
  type GearFilterChoices,
  parseGearFilters,
  validateGearFilters,
  writeGearFilters,
} from './gear-filters';

const choices: GearFilterChoices = {
  kinetic: {
    weaponHashes: new Set(['1001']),
    weaponTypeNames: new Set(['Hand Cannon']),
  },
  energy: {
    weaponHashes: new Set(['2001']),
    weaponTypeNames: new Set(['Shotgun']),
  },
  power: {
    weaponHashes: new Set(['3001']),
    weaponTypeNames: new Set(['Grenade Launcher']),
  },
  exoticArmorHashes: new Set(['4001']),
  traitPerkNames: new Set(['Kill Clip']),
  weaponRollKeys: new Set(['rose:123,456']),
};

it('reads a shared Loadouts selection before any facet choices are available', () => {
  const filters = parseGearFilters(
    new URLSearchParams(
      'mode=trials&kinetic=+1009+&energyType=Fusion+Rifle&exotic=4009&perk=Kill+Clip',
    ),
  );

  expect(filters).toEqual({
    kinetic: '1009',
    kineticType: '',
    energy: '',
    energyType: 'Fusion Rifle',
    power: '',
    powerType: '',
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
    exoticArmor: '4001',
    traitPerk: 'Kill Clip',
    weaponRoll: 'rose:123,456',
  });

  expect(params.toString()).toBe(
    'mode=trials&search=rose&kinetic=1001&energyType=Shotgun&power=3001&exotic=4001&roll=rose%3A123%2C456',
  );
  writeGearFilters(params, {});
  expect(params.toString()).toBe('mode=trials&search=rose');
});
