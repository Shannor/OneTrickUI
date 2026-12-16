import { describe, expect, it } from 'vitest';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeItemSnapshot,
} from '~/test/loadout-fixtures';

import {
  EXOTIC_TIER_TYPE,
  LEGENDARY_TIER_TYPE,
  RARITY_TEXT_CLASSES,
  getItemRarity,
  getRarityTextClass,
  getSnapshotItemRarity,
  getWeaponRarityClass,
} from './weapon-rarity';

describe('weapon-rarity helpers', () => {
  it('resolves exotic and legendary rarities from tierType or tierTypeName', () => {
    expect(getItemRarity({ tierType: EXOTIC_TIER_TYPE })).toBe('exotic');
    expect(getItemRarity({ tierTypeName: 'Exotic' })).toBe('exotic');
    expect(getItemRarity({ tierTypeName: 'EXOTIC' })).toBe('exotic');

    expect(getItemRarity({ tierType: LEGENDARY_TIER_TYPE })).toBe('legendary');
    expect(getItemRarity({ tierTypeName: 'Legendary' })).toBe('legendary');
    expect(getItemRarity({ tierTypeName: 'legendary' })).toBe('legendary');

    expect(getItemRarity({ tierType: 4, tierTypeName: 'Rare' })).toBe('other');
    expect(getItemRarity(undefined)).toBe('other');
    expect(getItemRarity(null)).toBe('other');
  });

  it('returns light and dark contrast text classes for Exotic and Legendary items', () => {
    expect(getRarityTextClass('exotic')).toBe(RARITY_TEXT_CLASSES.exotic);
    expect(getRarityTextClass('exotic')).toContain('dark:');
    expect(getRarityTextClass('legendary')).toBe(RARITY_TEXT_CLASSES.legendary);
    expect(getRarityTextClass('legendary')).toContain('dark:');
    expect(getRarityTextClass('other')).toBeUndefined();

    expect(getWeaponRarityClass({ tierType: EXOTIC_TIER_TYPE })).toBe(
      RARITY_TEXT_CLASSES.exotic,
    );
    expect(getWeaponRarityClass({ tierTypeName: 'Legendary' })).toBe(
      RARITY_TEXT_CLASSES.legendary,
    );
    expect(getWeaponRarityClass({ tierTypeName: 'Common' })).toBeUndefined();
  });

  it('extracts rarity from ItemSnapshot details', () => {
    const exoticArmor = makeItemSnapshot({
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'St0mp-EE5',
          tierType: EXOTIC_TIER_TYPE,
          tierTypeName: 'Exotic',
        }),
      }),
    });
    const legendaryWeapon = makeItemSnapshot({
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Rose',
          tierType: LEGENDARY_TIER_TYPE,
          tierTypeName: 'Legendary',
        }),
      }),
    });

    expect(getSnapshotItemRarity(exoticArmor)).toBe('exotic');
    expect(getSnapshotItemRarity(legendaryWeapon)).toBe('legendary');
    expect(getSnapshotItemRarity(undefined)).toBe('other');
  });
});
