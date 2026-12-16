import type {
  BaseItemInfo,
  CharacterSnapshot,
  ClassStat,
  DamageInfo,
  GunStat,
  ItemProperties,
  ItemSnapshot,
  Perk,
  SimilarSnapshotItem,
  Socket,
} from '~/api';

import { makeColor } from './api-helpers';

export function makeDamageInfo(
  overrides: Partial<DamageInfo> = {},
): DamageInfo {
  return {
    damageType: 'Kinetic',
    damageIcon: '/kinetic.png',
    transparentIcon: '/kinetic-transparent.png',
    color: makeColor(),
    ...overrides,
  };
}

export function makePerk(overrides: Partial<Perk> = {}): Perk {
  return {
    name: 'Slideshot',
    description: 'Sliding partially reloads this weapon.',
    hash: 3161816588n,
    iconPath: '/perk.png',
    ...overrides,
  };
}

export function makeGunStat(overrides: Partial<GunStat> = {}): GunStat {
  return {
    hash: 1240592695n,
    value: 75n,
    name: 'Range',
    description: 'Increases the effective range of this weapon.',
    ...overrides,
  };
}

export function makeSocket(overrides: Partial<Socket> = {}): Socket {
  return {
    plugHash: 1001,
    isEnabled: true,
    isVisible: true,
    name: 'Smallbore',
    description: 'Dual strength barrel.',
    icon: '/socket.png',
    itemTypeDisplayName: 'Barrel',
    ...overrides,
  };
}

export function makeBaseItemInfo(
  overrides: Partial<BaseItemInfo> = {},
): BaseItemInfo {
  return {
    name: 'Rose',
    icon: '/rose.png',
    itemHash: 882778888n,
    instanceId: 'inst-1',
    bucketHash: 1498876634n,
    itemTypeAndTierDisplayName: 'Legendary Hand Cannon',
    itemTypeDisplayName: 'Hand Cannon',
    tierTypeName: 'Legendary',
    tierType: 5,
    ...overrides,
  };
}

export function makeItemProperties(
  overrides: Partial<ItemProperties> = {},
): ItemProperties {
  return {
    baseInfo: makeBaseItemInfo(),
    perks: [],
    stats: {},
    sockets: [],
    ...overrides,
  };
}

export function makeItemSnapshot(
  overrides: Partial<ItemSnapshot> = {},
): ItemSnapshot {
  const itemHash = overrides.itemHash ?? 882778888n;
  const instanceId = overrides.instanceId ?? 'inst-1';
  const name = overrides.name ?? 'Rose';
  const bucketHash = overrides.bucketHash ?? 1498876634n;

  return {
    instanceId,
    name,
    itemHash,
    bucketHash,
    details: makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name,
        itemHash,
        instanceId,
        bucketHash,
      }),
    }),
    ...overrides,
  };
}

export function makeClassStat(overrides: Partial<ClassStat> = {}): ClassStat {
  return {
    name: 'Mobility',
    icon: '/mobility.png',
    hasIcon: true,
    description: 'Increases movement speed and maximum jump height.',
    statCategory: 0,
    aggregationType: 1,
    value: 100,
    ...overrides,
  };
}

export function makeSnapshot(
  overrides: Partial<CharacterSnapshot> = {},
): CharacterSnapshot {
  return {
    id: 'snap-1',
    name: 'Solar Hunter',
    userId: 'user-1',
    characterId: 'char-1',
    hash: 'hash-1',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    isFocused: false,
    loadout: {},
    ...overrides,
  };
}

export function makeSimilarSnapshot(
  overrides: Partial<SimilarSnapshotItem> = {},
): SimilarSnapshotItem {
  const tier = overrides.tier ?? 'high';

  return {
    snapshot: makeSnapshot({ id: 'snap-similar-1', name: 'Similar Loadout' }),
    tier,
    exoticArmorMatch: tier === 'high',
    powerWeaponMatch: true,
    armorSetBonusMatch: true,
    ...overrides,
  };
}
