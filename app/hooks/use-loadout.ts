import type {
  CharacterSnapshot,
  GetSimilarSnapshotsResponse,
  GunStat,
  InstancePerformance,
  ItemSnapshot,
  Loadout,
  Perk,
  Socket,
  UniqueStatValue,
} from '~/api';
import { calculatePercentage } from '~/calculations/precision';
import { getItemIconUrl } from '~/lib/utils';
import {
  findCatalystMarkerSocket,
  findEnhancedSocket,
  toSlimEnhancedSocket,
} from '~/lib/weapon-enhancement';

const PRECISION_KILLS_KEY = 'uniqueWeaponPrecisionKills';
const UNIQUE_KILLS_KEY = 'uniqueWeaponKills';

export const KINETIC_BUCKET = 1498876634;
export const ENERGY_BUCKET = 2465295065;
export const POWER_BUCKET = 953998645;
export const SUBCLASS_BUCKET = 3284755031;

export const HELMET_BUCKET = 3448274439;
export const GAUNTLETS_BUCKET = 3551918588;
export const CHEST_BUCKET = 14239492;
export const LEG_BUCKET = 20886954;
export const CLASS_ARMOR_BUCKET = 1585787867;

export const ARMOR_BUCKETS = [
  HELMET_BUCKET,
  GAUNTLETS_BUCKET,
  CHEST_BUCKET,
  LEG_BUCKET,
  CLASS_ARMOR_BUCKET,
] as const;

export const GEAR_BUCKETS = [
  KINETIC_BUCKET,
  ENERGY_BUCKET,
  POWER_BUCKET,
  ...ARMOR_BUCKETS,
] as const;

const Kinetic = KINETIC_BUCKET;
const Energy = ENERGY_BUCKET;
const Power = POWER_BUCKET;

const HelmetArmor = HELMET_BUCKET;
const GauntletsArmor = GAUNTLETS_BUCKET;
const ChestArmor = CHEST_BUCKET;
const LegArmor = LEG_BUCKET;
const ClassArmor = CLASS_ARMOR_BUCKET;

interface Stats {
  precisionKills: number;
  kills: number;
}

export type ItemSnapshotWithLegacyProps = ItemSnapshot & {
  itemProperties?: {
    baseInfo?: {
      instanceId?: string;
      tierType?: number;
      tierTypeName?: string;
    };
  };
};

export function effectiveInstanceId(
  item?: ItemSnapshotWithLegacyProps,
): string {
  if (!item) return '';
  const hashStr = item.itemHash ? String(item.itemHash) : '';
  const detailsBaseId = item.details?.baseInfo?.instanceId ?? '';
  const propsBaseId = item.itemProperties?.baseInfo?.instanceId ?? '';
  const baseId =
    detailsBaseId && detailsBaseId !== hashStr
      ? detailsBaseId
      : propsBaseId || detailsBaseId;
  const topId = item.instanceId ?? '';
  if (baseId && baseId !== hashStr) return baseId;
  if (topId && topId !== hashStr) return topId;
  return baseId || topId;
}

export function buildDimSearchQuery(loadout?: Loadout): string {
  if (!loadout) return '';

  const queries: string[] = [];
  for (const bucket of GEAR_BUCKETS) {
    const item = loadout[bucket];
    if (!item) continue;
    const id = effectiveInstanceId(item);
    if (!id || id === '0' || id === String(item.itemHash)) continue;
    queries.push(`(id:'${id}')`);
  }

  return queries.join(' OR ');
}

const DIM_LOADOUTS_URL = 'https://app.destinyitemmanager.com/loadouts';
const DIM_DEFAULT_LOADOUT_ID = 'onetrick';
const DIM_DEFAULT_LOADOUT_NAME = '1 Trick Loadout';
const DIM_UNINSTANCED_ITEM_ID = '0';
const DIM_NUMERIC_ID_PATTERN = /^\d{1,32}$/;
const EMPTY_SOCKET_NAME_PATTERN = /^empty\b/i;

const DESTINY_CLASS_TYPE = {
  titan: 0,
  hunter: 1,
  warlock: 2,
  unknown: 3,
} as const;

const PRISMATIC_SUBCLASS_HASHES = new Set<number>([
  4282591831, // Prismatic Hunter
  1616346845, // Prismatic Titan
  3893112950, // Prismatic Warlock
]);

const SUBCLASS_SOCKET_INDEX = {
  classAbility: 0,
  movementAbility: 1,
  superAbility: 2,
  meleeAbility: 3,
  grenadeAbility: 4,
  prismaticUtility: 5,
  prismaticGrenade: 6,
  standardAspectStart: 5,
  standardFragmentStart: 7,
  prismaticAspectStart: 7,
  prismaticFragmentStart: 9,
  maxAspects: 2,
  maxFragments: 6,
} as const;

export interface DimLoadoutItem {
  id: string;
  hash: number;
  socketOverrides?: Record<number, number>;
}

export interface DimApiLoadout {
  id: string;
  name: string;
  notes?: string;
  classType: number;
  clearSpace: boolean;
  equipped: DimLoadoutItem[];
  unequipped: DimLoadoutItem[];
  parameters?: {
    mods?: number[];
    autoStatMods?: boolean;
    exoticArmorHash?: number;
    setBonuses?: Record<number, number>;
  };
}

export interface BuildDimLoadoutUrlOptions {
  snapshot?: CharacterSnapshot | null;
  characterClass?: string;
  isOwner?: boolean;
}

function resolveDimClassType(characterClass?: string): number {
  const normalized = characterClass?.trim().toLowerCase();
  if (normalized === 'titan') return DESTINY_CLASS_TYPE.titan;
  if (normalized === 'hunter') return DESTINY_CLASS_TYPE.hunter;
  if (normalized === 'warlock') return DESTINY_CLASS_TYPE.warlock;
  return DESTINY_CLASS_TYPE.unknown;
}

function resolveDimItemId(
  item: ItemSnapshotWithLegacyProps,
  includeInstanceId: boolean,
): string {
  if (!includeInstanceId) return DIM_UNINSTANCED_ITEM_ID;
  const instanceId = effectiveInstanceId(item);
  if (
    !instanceId ||
    instanceId === DIM_UNINSTANCED_ITEM_ID ||
    instanceId === String(item.itemHash) ||
    !DIM_NUMERIC_ID_PATTERN.test(instanceId)
  ) {
    return DIM_UNINSTANCED_ITEM_ID;
  }
  return instanceId;
}

function isActiveArmorModSocket(socket: Socket): boolean {
  if (!socket.isVisible || !socket.isEnabled) return false;
  const plugHash = Number(socket.plugHash);
  if (!Number.isFinite(plugHash) || plugHash <= 0) return false;
  if (!socket.itemTypeDisplayName?.toLowerCase().includes('mod')) return false;
  if (socket.name && EMPTY_SOCKET_NAME_PATTERN.test(socket.name.trim())) {
    return false;
  }
  return true;
}

function extractArmorModHashes(loadout: Loadout): number[] {
  const mods: number[] = [];
  for (const bucket of ARMOR_BUCKETS) {
    const armor = loadout[bucket];
    const sockets = armor?.details?.sockets;
    if (!sockets || sockets.length === 0) continue;
    for (const socket of sockets) {
      if (isActiveArmorModSocket(socket)) {
        mods.push(Number(socket.plugHash));
      }
    }
  }
  return mods;
}

function isPrismaticSubclass(subclassHash: number, sockets: Socket[]): boolean {
  if (PRISMATIC_SUBCLASS_HASHES.has(subclassHash)) return true;
  return sockets.some((socket) => {
    const typeName = socket.itemTypeDisplayName?.toLowerCase() ?? '';
    return (
      typeName.includes('prismatic') || typeName.includes('utility ability')
    );
  });
}

export function isActiveSubclassSocket(socket: Socket): boolean {
  if (!socket.isVisible || !socket.isEnabled) return false;
  const plugHash = Number(socket.plugHash);
  if (!Number.isFinite(plugHash) || plugHash <= 0) return false;
  if (socket.name && EMPTY_SOCKET_NAME_PATTERN.test(socket.name.trim())) {
    return false;
  }
  return Boolean(socket.itemTypeDisplayName?.trim());
}

function extractSubclassSocketOverrides(
  subclass: ItemSnapshot,
  subclassHash: number,
): Record<number, number> | undefined {
  const sockets = subclass.details?.sockets;
  if (!sockets || sockets.length === 0) return undefined;

  const prismatic = isPrismaticSubclass(subclassHash, sockets);
  const aspectStart = prismatic
    ? SUBCLASS_SOCKET_INDEX.prismaticAspectStart
    : SUBCLASS_SOCKET_INDEX.standardAspectStart;
  const fragmentStart = prismatic
    ? SUBCLASS_SOCKET_INDEX.prismaticFragmentStart
    : SUBCLASS_SOCKET_INDEX.standardFragmentStart;

  const overrides: Record<number, number> = {};
  let aspectCount = 0;
  let fragmentCount = 0;

  for (const socket of sockets) {
    if (!isActiveSubclassSocket(socket)) continue;
    const plugHash = Number(socket.plugHash);
    const typeName = socket.itemTypeDisplayName!.toLowerCase();

    if (typeName.includes('aspect')) {
      if (aspectCount < SUBCLASS_SOCKET_INDEX.maxAspects) {
        overrides[aspectStart + aspectCount] = plugHash;
        aspectCount++;
      }
      continue;
    }

    if (typeName.includes('fragment')) {
      if (fragmentCount < SUBCLASS_SOCKET_INDEX.maxFragments) {
        overrides[fragmentStart + fragmentCount] = plugHash;
        fragmentCount++;
      }
      continue;
    }

    if (typeName.includes('prismatic grenade')) {
      if (prismatic) {
        overrides[SUBCLASS_SOCKET_INDEX.prismaticGrenade] = plugHash;
      }
      continue;
    }

    if (typeName.includes('utility')) {
      if (prismatic) {
        overrides[SUBCLASS_SOCKET_INDEX.prismaticUtility] = plugHash;
      }
      continue;
    }

    if (typeName.includes('class')) {
      overrides[SUBCLASS_SOCKET_INDEX.classAbility] = plugHash;
    } else if (typeName.includes('movement')) {
      overrides[SUBCLASS_SOCKET_INDEX.movementAbility] = plugHash;
    } else if (typeName.includes('super')) {
      overrides[SUBCLASS_SOCKET_INDEX.superAbility] = plugHash;
    } else if (typeName.includes('melee')) {
      overrides[SUBCLASS_SOCKET_INDEX.meleeAbility] = plugHash;
    } else if (typeName.includes('grenade')) {
      overrides[SUBCLASS_SOCKET_INDEX.grenadeAbility] = plugHash;
    }
  }

  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

function buildDimSetBonusConstraints(
  bonuses: CharacterSnapshot['armorSetBonuses'],
): Record<number, number> {
  const constraints: Record<number, number> = {};
  for (const { setHash, activeCount } of bonuses ?? []) {
    const hash = Number(setHash);
    if (!Number.isSafeInteger(hash) || hash <= 0 || activeCount < 2) continue;
    const piecesRequired = activeCount >= 4 ? 4 : 2;
    constraints[hash] = Math.max(constraints[hash] ?? 0, piecesRequired);
  }
  return constraints;
}

export function buildDimLoadoutUrl({
  snapshot,
  characterClass,
  isOwner = true,
}: BuildDimLoadoutUrlOptions): string | null {
  const loadout = snapshot?.loadout;
  if (!snapshot || !loadout) return null;

  const classType = resolveDimClassType(characterClass);
  if (!isOwner && classType === DESTINY_CLASS_TYPE.unknown) return null;

  const equipped: DimLoadoutItem[] = [];

  let exoticArmorHash: number | undefined;

  for (const bucket of GEAR_BUCKETS) {
    const item = loadout[bucket];
    if (!item) continue;
    const hash = Number(item.itemHash);
    if (!Number.isFinite(hash) || hash <= 0) continue;
    if (
      !isOwner &&
      ARMOR_BUCKETS.some((armorBucket) => armorBucket === bucket)
    ) {
      if (exoticArmorHash === undefined && isExoticItem(item)) {
        exoticArmorHash = hash;
      }
      continue;
    }
    equipped.push({
      id: resolveDimItemId(item, isOwner),
      hash,
    });
  }

  const subclass = loadout[SUBCLASS_BUCKET];
  if (subclass) {
    const subclassHash = Number(subclass.itemHash);
    if (Number.isFinite(subclassHash) && subclassHash > 0) {
      const socketOverrides = extractSubclassSocketOverrides(
        subclass,
        subclassHash,
      );
      equipped.push({
        id: DIM_UNINSTANCED_ITEM_ID,
        hash: subclassHash,
        ...(socketOverrides ? { socketOverrides } : {}),
      });
    }
  }

  const name = snapshot.name?.trim() || DIM_DEFAULT_LOADOUT_NAME;
  const notes = snapshot.description?.trim();
  const mods = extractArmorModHashes(loadout);
  const setBonuses = isOwner
    ? {}
    : buildDimSetBonusConstraints(snapshot.armorSetBonuses);
  const parameters: NonNullable<DimApiLoadout['parameters']> = {
    ...(mods.length > 0 ? { mods } : {}),
    ...(!isOwner && mods.length > 0 ? { autoStatMods: false } : {}),
    ...(exoticArmorHash !== undefined ? { exoticArmorHash } : {}),
    ...(Object.keys(setBonuses).length > 0 ? { setBonuses } : {}),
  };
  const hasParameters = Object.keys(parameters).length > 0;
  if (equipped.length === 0 && (isOwner || !hasParameters)) return null;

  const payload: DimApiLoadout = {
    id: DIM_DEFAULT_LOADOUT_ID,
    name,
    ...(notes ? { notes } : {}),
    classType,
    clearSpace: false,
    equipped,
    unequipped: [],
    ...(hasParameters ? { parameters } : {}),
  };

  return `${DIM_LOADOUTS_URL}?loadout=${encodeURIComponent(JSON.stringify(payload))}`;
}

export function getSnapshotCompatibilityKey(
  snapshot?: CharacterSnapshot | null,
): string | null {
  if (!snapshot?.loadout) return null;

  const kineticId = effectiveInstanceId(snapshot.loadout[KINETIC_BUCKET]);
  if (!kineticId) return null;

  const energyId = effectiveInstanceId(snapshot.loadout[ENERGY_BUCKET]);
  if (!energyId) return null;

  const subclassHash = snapshot.loadout[SUBCLASS_BUCKET]?.itemHash;
  if (!subclassHash || String(subclassHash) === '0') return null;

  return `${kineticId}:${energyId}:${String(subclassHash)}`;
}

export function areSnapshotsCompatible(
  base?: CharacterSnapshot | null,
  candidate?: CharacterSnapshot | null,
): boolean {
  if (!base || !candidate || base.id === candidate.id) return false;
  const baseKey = getSnapshotCompatibilityKey(base);
  if (!baseKey) return false;
  return baseKey === getSnapshotCompatibilityKey(candidate);
}

export function groupSnapshotsByCompatibility(
  snapshots: CharacterSnapshot[],
): Record<string, CharacterSnapshot[]> {
  const groups = new Map<string, CharacterSnapshot[]>();

  for (const snapshot of snapshots) {
    const key = getSnapshotCompatibilityKey(snapshot);
    if (!key) continue;
    const existing = groups.get(key);
    if (existing) {
      existing.push(snapshot);
    } else {
      groups.set(key, [snapshot]);
    }
  }

  const compatibleById: Record<string, CharacterSnapshot[]> = {};
  for (const snapshot of snapshots) {
    const key = getSnapshotCompatibilityKey(snapshot);
    if (!key) {
      compatibleById[snapshot.id] = [];
      continue;
    }
    const group = groups.get(key) ?? [];
    compatibleById[snapshot.id] = group.filter(
      (other) => other.id !== snapshot.id,
    );
  }

  return compatibleById;
}

export function isExoticItem(item?: ItemSnapshotWithLegacyProps): boolean {
  if (!item) return false;
  const baseInfo = item.details?.baseInfo ?? item.itemProperties?.baseInfo;
  if (!baseInfo) return false;
  return (
    baseInfo.tierType === 6 || baseInfo.tierTypeName?.toLowerCase() === 'exotic'
  );
}

export function getWeapons(loadout?: Loadout): ItemSnapshot[] {
  if (!loadout) {
    return [];
  }
  const kinetic = loadout[Kinetic];
  const energy = loadout[Energy];
  const power = loadout[Power];
  return [kinetic, energy, power].filter(Boolean) as ItemSnapshot[];
}

export function getExotic(loadout?: Loadout): {
  weapon?: ItemSnapshot;
  armor?: ItemSnapshot;
} {
  if (!loadout) {
    return {};
  }
  // Get weapons
  const kinetic = loadout[Kinetic];
  const energy = loadout[Energy];
  const power = loadout[Power];

  // Get armor
  const helmet = loadout[HelmetArmor];
  const gauntlets = loadout[GauntletsArmor];
  const chest = loadout[ChestArmor];
  const leg = loadout[LegArmor];
  const classArmor = loadout[ClassArmor];

  const weapons = [kinetic, energy, power];
  const armor = [helmet, gauntlets, chest, leg, classArmor];
  const exoticWeapon = weapons.find((item) => isExoticItem(item));
  const exoticArmor = armor.find((item) => isExoticItem(item));
  return { weapon: exoticWeapon, armor: exoticArmor };
}

export function getWeaponStats(performances?: InstancePerformance[]) {
  if (!performances) {
    return {};
  }
  return performances.reduce(
    (state, currentValue) => {
      Object.entries(currentValue.weapons).forEach(([key, weapon]) => {
        if (!weapon.stats) {
          return;
        }
        if (state[key]) {
          state[key].kills += weapon.stats[UNIQUE_KILLS_KEY].basic.value ?? 0;
          state[key].precisionKills +=
            weapon.stats[PRECISION_KILLS_KEY].basic.value ?? 0;
        } else {
          state[key] = {
            precisionKills: weapon.stats[PRECISION_KILLS_KEY].basic.value ?? 0,
            kills: weapon.stats[UNIQUE_KILLS_KEY].basic.value ?? 0,
          };
        }
      });
      return state;
    },
    {} as Record<string, Stats>,
  );
}

export function createStats(
  weaponStats: Record<string, Stats>,
  item: ItemSnapshot,
): Record<string, UniqueStatValue> | undefined {
  const hashKey = String(item.itemHash);
  if (!weaponStats[hashKey]) {
    return;
  }
  const kills = weaponStats[hashKey]?.kills ?? 0;
  const precision = weaponStats[hashKey]?.precisionKills ?? 0;
  return {
    uniqueWeaponKills: {
      name: 'kills',
      basic: {
        value: kills,
        displayValue: kills.toString(),
      },
    },
    uniqueWeaponPrecisionKills: {
      basic: {
        value: precision,
        displayValue: precision.toString(),
      },
    },
    uniqueWeaponKillsPrecisionKills: {
      basic: {
        value: calculatePercentage(precision, kills),
        displayValue: `${calculatePercentage(precision, kills).toFixed(2)}%`,
      },
    },
  };
}

export function getDetailWeapons(
  loadout?: Loadout,
  performances?: InstancePerformance[],
): (ItemSnapshot & { stats?: Record<string, UniqueStatValue> })[] {
  if (!loadout) return [];

  const weaponStats = getWeaponStats(performances);
  const ordered = getWeapons(loadout);
  return ordered.map((item) => {
    return {
      ...item,
      stats: createStats(weaponStats, item),
    };
  });
}

export function useClassStats(snapshot?: CharacterSnapshot) {
  return Object.values(snapshot?.stats ?? {})
    .map((stat) => ({
      stat: stat.name,
      value: stat.value ?? 0,
    }))
    .filter((it) => it.stat !== 'Power');
}

type SlimSubclassKind = 'subclass' | 'subclass-comparison';
type SlimWeaponKind = 'weapon' | 'weapon-comparison';
type SlimItemKind = SlimSubclassKind | SlimWeaponKind | 'armor';

function isActiveWeaponTraitSocket(socket: Socket): boolean {
  if (!socket.isVisible || !socket.isEnabled || !socket.plugHash) {
    return false;
  }
  const name = socket.name?.trim().toLowerCase() ?? '';
  if (!name || name.startsWith('empty ')) {
    return false;
  }
  const type = (
    socket.itemTypeDisplayName ||
    socket.itemTypeTieredDisplayName ||
    ''
  )
    .trim()
    .toLowerCase();
  return Boolean(type) && !type.includes('empty') && type.includes('trait');
}

function slimItemSockets(
  sockets: Socket[] | undefined,
  kind: SlimItemKind,
  isExotic: boolean,
): Socket[] {
  if (!sockets || sockets.length === 0) {
    return [];
  }

  if (kind === 'subclass' || kind === 'subclass-comparison') {
    const visibleSocketTypes =
      kind === 'subclass-comparison'
        ? ['super', 'aspect', 'fragment']
        : ['super'];
    return sockets
      .filter((socket) => {
        const type = socket.itemTypeDisplayName?.toLowerCase() ?? '';
        return (
          socket.isVisible &&
          socket.isEnabled &&
          visibleSocketTypes.some((socketType) => type.includes(socketType))
        );
      })
      .map((socket) => ({
        name: socket.name,
        icon: socket.icon,
        isVisible: socket.isVisible,
        isEnabled: socket.isEnabled,
        itemTypeDisplayName: socket.itemTypeDisplayName,
        itemTypeTieredDisplayName: socket.itemTypeTieredDisplayName ?? '',
        plugHash: socket.plugHash,
        description: '',
      }));
  }

  if (kind === 'weapon' || kind === 'weapon-comparison') {
    const slimWeaponSockets: Socket[] = [];
    const seenPlugHashes = new Set<number>();
    const enhancedSocket = findEnhancedSocket(sockets);
    if (enhancedSocket) {
      slimWeaponSockets.push(toSlimEnhancedSocket(enhancedSocket));
      seenPlugHashes.add(enhancedSocket.plugHash);
    }

    const catalystSocket = findCatalystMarkerSocket(sockets, isExotic);
    if (
      catalystSocket &&
      !seenPlugHashes.has(catalystSocket.plugHash)
    ) {
      slimWeaponSockets.push(toSlimEnhancedSocket(catalystSocket));
      seenPlugHashes.add(catalystSocket.plugHash);
    }

    if (kind === 'weapon-comparison') {
      for (const socket of sockets) {
        if (
          isActiveWeaponTraitSocket(socket) &&
          !seenPlugHashes.has(socket.plugHash)
        ) {
          seenPlugHashes.add(socket.plugHash);
          slimWeaponSockets.push({
            name: socket.name,
            icon: socket.icon,
            isVisible: socket.isVisible,
            isEnabled: socket.isEnabled,
            itemTypeDisplayName: socket.itemTypeDisplayName,
            itemTypeTieredDisplayName: socket.itemTypeTieredDisplayName ?? '',
            plugHash: socket.plugHash,
            description: '',
          });
        }
      }
    }

    return slimWeaponSockets;
  }

  return [];
}

function slimItemSnapshot(
  item: ItemSnapshot,
  kind: SlimItemKind,
): ItemSnapshot {
  const isSubclass = kind === 'subclass' || kind === 'subclass-comparison';
  const baseInfo = item.details?.baseInfo;
  const slimStats: Record<string, GunStat> = {};

  if (!isSubclass && item.details?.stats) {
    for (const [key, stat] of Object.entries(item.details.stats)) {
      if (stat) {
        slimStats[key] = {
          hash: stat.hash,
          name: stat.name,
          value: stat.value,
          description: '',
        };
      }
    }
  }

  const slimPerks: Perk[] =
    !isSubclass && item.details?.perks
      ? item.details.perks
          .filter((perk) => Boolean(perk?.name))
          .slice(0, 4)
          .map((perk) => ({
            hash: perk.hash,
            name: perk.name,
            iconPath: perk.iconPath,
            description: '',
          }))
      : [];

  const slimSockets = slimItemSockets(
    item.details?.sockets,
    kind,
    isExoticItem(item),
  );

  return {
    itemHash: item.itemHash,
    instanceId: item.instanceId,
    name: item.name,
    details: {
      baseInfo: baseInfo
        ? {
            bucketHash: baseInfo.bucketHash,
            icon: getItemIconUrl(item.details) || baseInfo.icon,
            instanceId: baseInfo.instanceId,
            itemHash: baseInfo.itemHash,
            itemTypeAndTierDisplayName: baseInfo.itemTypeAndTierDisplayName,
            itemTypeDisplayName: baseInfo.itemTypeDisplayName,
            name: baseInfo.name,
            tierType: baseInfo.tierType,
            tierTypeName: baseInfo.tierTypeName,
          }
        : (undefined as unknown as ItemSnapshot['details']['baseInfo']),
      stats: slimStats,
      perks: slimPerks,
      sockets: slimSockets,
    },
  };
}

/**
 * Strips unused Legendary armor buckets and verbose Bungie manifest descriptions/sockets
 * before serializing snapshots in list loaders or comparison modals (~88% payload reduction).
 */
export function slimSnapshotForCard(
  snapshot: CharacterSnapshot,
): CharacterSnapshot {
  return slimSnapshot(snapshot, 'subclass', 'weapon');
}

export interface SlimComparisonOptions {
  includeWeaponTraits?: boolean;
}

export function slimSnapshotForComparison(
  snapshot: CharacterSnapshot,
  options?: SlimComparisonOptions,
): CharacterSnapshot {
  return slimSnapshot(
    snapshot,
    'subclass-comparison',
    options?.includeWeaponTraits ? 'weapon-comparison' : 'weapon',
  );
}

function slimSnapshot(
  snapshot: CharacterSnapshot,
  subclassKind: SlimSubclassKind,
  weaponKind: SlimWeaponKind,
): CharacterSnapshot {
  const slimLoadout: Loadout = {};

  if (snapshot.loadout) {
    for (const bucket of [
      SUBCLASS_BUCKET,
      KINETIC_BUCKET,
      ENERGY_BUCKET,
      POWER_BUCKET,
    ]) {
      const item = snapshot.loadout[bucket];
      if (item) {
        let itemKind: SlimItemKind = 'weapon';
        if (bucket === SUBCLASS_BUCKET) {
          itemKind = subclassKind;
        } else if (bucket === KINETIC_BUCKET || bucket === ENERGY_BUCKET) {
          itemKind = weaponKind;
        }
        slimLoadout[bucket] = slimItemSnapshot(item, itemKind);
      }
    }

    for (const armorBucket of ARMOR_BUCKETS) {
      const armorItem = snapshot.loadout[armorBucket];
      if (armorItem && isExoticItem(armorItem)) {
        slimLoadout[armorBucket] = slimItemSnapshot(armorItem, 'armor');
      }
    }
  }

  let slimClassStats: CharacterSnapshot['stats'];
  if (snapshot.stats) {
    slimClassStats = {};
    for (const [key, stat] of Object.entries(snapshot.stats)) {
      if (stat?.name && stat.name !== 'Power') {
        slimClassStats[key] = {
          ...stat,
          description: '',
        };
      }
    }
  }

  return {
    ...snapshot,
    loadout: slimLoadout,
    ...(slimClassStats ? { stats: slimClassStats } : {}),
  };
}

export function slimSimilarSnapshotPage(
  page: GetSimilarSnapshotsResponse,
  options?: SlimComparisonOptions,
): GetSimilarSnapshotsResponse {
  return {
    ...page,
    target: slimSnapshotForComparison(page.target, options),
    items: page.items.map((item) => ({
      ...item,
      snapshot: slimSnapshotForComparison(item.snapshot, options),
    })),
  };
}
