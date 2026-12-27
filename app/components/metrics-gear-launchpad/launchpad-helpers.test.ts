import { describe, expect, it } from 'vitest';
import {
  type GearFilterOptions,
  type GearFilterSelection,
  parseGearFilters,
} from '~/lib/gear-filters';

import { deriveQuickFilters, pruneDraftToOptions } from './launchpad-helpers';

function makeEmptyOptions(
  overrides: Partial<GearFilterOptions> = {},
): GearFilterOptions {
  return {
    kinetic: { weapons: [], weaponTypes: [], frames: [] },
    energy: { weapons: [], weaponTypes: [], frames: [] },
    power: { weapons: [], weaponTypes: [], frames: [] },
    exoticArmor: [],
    traitPerks: [],
    intrinsicFrames: [],
    weaponRolls: [],
    ...overrides,
  };
}

describe('deriveQuickFilters', () => {
  it('returns an empty list when no gear options exist', () => {
    expect(deriveQuickFilters(makeEmptyOptions())).toEqual([]);
  });

  it('leads with the top Exotic Armor and prioritizes Kinetic and Energy weapons over Power weapons', () => {
    const options = makeEmptyOptions({
      exoticArmor: [
        { value: 'ex-1', label: 'St0mp-EE5', count: 40, tierType: 6 },
        { value: 'ex-2', label: 'Wormhusk Crown', count: 15, tierType: 6 },
      ],
      kinetic: {
        weapons: [
          { value: 'k-1', label: 'Rose', count: 25, tierType: 5 },
          { value: 'k-2', label: 'Ace of Spades', count: 25, tierType: 6 },
        ],
        weaponTypes: [],
        frames: [],
      },
      energy: {
        weapons: [
          { value: 'e-1', label: 'Matador 64', count: 30, tierType: 5 },
          { value: 'e-2', label: 'Beloved', count: 10, tierType: 5 },
        ],
        weaponTypes: [],
        frames: [],
      },
      power: {
        weapons: [
          { value: 'p-1', label: 'Hammerhead', count: 99, tierType: 5 },
        ],
        weaponTypes: [],
        frames: [],
      },
    });

    const shortcuts = deriveQuickFilters(options);

    expect(shortcuts.map((item) => item.key)).toEqual([
      'exotic:ex-1',
      'energy:e-1',
      'kinetic:k-2',
      'kinetic:k-1',
    ]);
    expect(shortcuts[0]).toMatchObject({
      group: 'Armor',
      label: 'St0mp-EE5',
      filters: { exoticArmor: 'ex-1' },
    });
    expect(shortcuts[1]).toMatchObject({
      group: 'Energy',
      label: 'Matador 64',
      filters: { energy: 'e-1' },
    });
  });

  it('backfills from Power weapons when fewer than three Kinetic and Energy weapons exist', () => {
    const options = makeEmptyOptions({
      kinetic: {
        weapons: [{ value: 'k-1', label: 'Rose', count: 12, tierType: 5 }],
        weaponTypes: [],
        frames: [],
      },
      power: {
        weapons: [
          { value: 'p-2', label: 'Apex Predator', count: 8, tierType: 5 },
          { value: 'p-1', label: 'Hammerhead', count: 20, tierType: 5 },
        ],
        weaponTypes: [],
        frames: [],
      },
    });

    const shortcuts = deriveQuickFilters(options);

    expect(shortcuts.map((item) => item.key)).toEqual([
      'kinetic:k-1',
      'power:p-1',
      'power:p-2',
    ]);
  });
});

describe('pruneDraftToOptions', () => {
  it('clears weapon hashes, weapon types, and exotic armor missing from options while preserving valid selections', () => {
    const baseDraft: GearFilterSelection = {
      ...parseGearFilters(new URLSearchParams()),
      kinetic: 'k-valid',
      energy: 'e-stale',
      powerType: 'Rocket Launcher',
      kineticType: 'Stale Type',
      exoticArmor: 'ex-stale',
      kineticFrame: '601',
    };
    const options = makeEmptyOptions({
      kinetic: {
        weapons: [{ value: 'k-valid', label: 'Rose', count: 10 }],
        weaponTypes: [],
        frames: [],
      },
      power: {
        weapons: [],
        weaponTypes: [
          { value: 'Rocket Launcher', label: 'Rocket Launcher', count: 4 },
        ],
        frames: [],
      },
      exoticArmor: [{ value: 'ex-valid', label: 'St0mp-EE5', count: 8 }],
    });

    const pruned = pruneDraftToOptions(baseDraft, options);

    expect(pruned.kinetic).toBe('k-valid');
    expect(pruned.energy).toBe('');
    expect(pruned.powerType).toBe('Rocket Launcher');
    expect(pruned.kineticType).toBe('');
    expect(pruned.exoticArmor).toBe('');
    expect(pruned.kineticFrame).toBe('601');
  });
});
