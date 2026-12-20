import type {
  TelemetryIntrinsicFrame,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import {
  GEAR_WEAPON_SLOTS,
  type GearFilterSelection,
  type GearWeaponSlot,
  getGearFrameFilters,
  hasActiveGearFilter,
} from '~/lib/gear-filters';
import {
  type NormalizedTraitPerk,
  buildWeaponRollKey,
  normalizeTraitPerkNameKey,
  normalizeWeaponTraitPerks,
} from '~/lib/metrics-perk-insights';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

export const MAX_TELEMETRY_KILL_SHARE_WEAPONS = 8;

const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
const FALLBACK_EXOTIC_ARMOR_NAME = 'Unknown Exotic Armor';

export type TelemetryWeaponSlot = GearWeaponSlot;
const WEAPON_SLOTS = GEAR_WEAPON_SLOTS;

const BUCKET_HASH_TO_SLOT: ReadonlyMap<number, TelemetryWeaponSlot> = new Map([
  [KineticBucket, 'kinetic'],
  [EnergyBucket, 'energy'],
  [PowerBucket, 'power'],
]);

export interface MetricsGearTraitPerkOption {
  name: string;
  icon?: string;
  matchCount: number;
  weaponCount: number;
}

export interface MetricsGearWeaponRollOption {
  rollKey: string;
  weaponHash: string;
  weaponName: string;
  slot: TelemetryWeaponSlot;
  traitPerks: NormalizedTraitPerk[];
  matchCount: number;
}

export interface MetricsGearWeaponOption {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot?: TelemetryWeaponSlot;
  matchCount: number;
  kills: number;
}

export interface MetricsGearWeaponTypeOption {
  name: string;
  matchCount: number;
}

export interface MetricsGearExoticArmorOption {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  matchCount: number;
}

export interface MetricsGearSlotOptions {
  weapons: MetricsGearWeaponOption[];
  weaponTypes: MetricsGearWeaponTypeOption[];
  weaponHashes: ReadonlySet<string>;
  weaponTypeNames: ReadonlySet<string>;
  frames: MetricsIntrinsicFrameOption[];
  frameHashes: ReadonlySet<string>;
}

export interface MetricsGearFilterOptions {
  kinetic: MetricsGearSlotOptions;
  energy: MetricsGearSlotOptions;
  power: MetricsGearSlotOptions;
  intrinsicFrames: MetricsIntrinsicFrameOption[];
  intrinsicFrameHashes: ReadonlySet<string>;
  exoticArmor: MetricsGearExoticArmorOption[];
  exoticArmorHashes: ReadonlySet<string>;
  traitPerks: MetricsGearTraitPerkOption[];
  traitPerkNames: ReadonlySet<string>;
  weaponRolls: MetricsGearWeaponRollOption[];
  weaponRollKeys: ReadonlySet<string>;
}

export interface TelemetryKillBreakdownOptions {
  highlightedWeaponHashes?: readonly string[];
  hasWeaponTelemetry?: boolean;
  maxWeapons?: number;
}

export interface ResolvedWeaponSlot {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot?: TelemetryWeaponSlot;
  instanceId?: string;
  traitPerks: NormalizedTraitPerk[];
  rollKey?: string;
  intrinsicFrame?: ResolvedIntrinsicFrame;
}

export interface ResolvedIntrinsicFrame {
  hash: string;
  name: string;
  icon?: string;
}

interface MetricsIntrinsicFrameOption extends ResolvedIntrinsicFrame {
  matchCount: number;
  weaponNames: Set<string>;
}

interface SlotAccumulator {
  weapons: Map<string, MetricsGearWeaponOption>;
  weaponTypes: Map<string, number>;
  frames: Map<string, MetricsIntrinsicFrameOption>;
}

interface SlotFilterPair {
  weapon: string;
  weaponType: string;
}

function isValidHash(hash: string): boolean {
  return Boolean(hash && hash !== '0');
}

function resolveBucketWeaponSlot(
  bucketHash?: bigint | number,
): TelemetryWeaponSlot | undefined {
  return bucketHash == null
    ? undefined
    : BUCKET_HASH_TO_SLOT.get(Number(bucketHash));
}

function getSlotFilterPair(
  filters: GearFilterSelection,
  slot: TelemetryWeaponSlot,
): SlotFilterPair {
  if (slot === 'kinetic') {
    return { weapon: filters.kinetic, weaponType: filters.kineticType };
  }
  if (slot === 'energy') {
    return { weapon: filters.energy, weaponType: filters.energyType };
  }
  return { weapon: filters.power, weaponType: filters.powerType };
}

function clearSlotFilter(
  filters: GearFilterSelection,
  slot: TelemetryWeaponSlot,
): GearFilterSelection {
  if (slot === 'kinetic') {
    return { ...filters, kinetic: '', kineticType: '' };
  }
  if (slot === 'energy') {
    return { ...filters, energy: '', energyType: '' };
  }
  return { ...filters, power: '', powerType: '' };
}

function hasAnyWeaponFilter(filters: GearFilterSelection): boolean {
  return WEAPON_SLOTS.some((slot) => {
    const { weapon, weaponType } = getSlotFilterPair(filters, slot);
    return Boolean(weapon || weaponType);
  });
}

function compareByMatchCountAndName(
  a: { matchCount: number; name: string },
  b: { matchCount: number; name: string },
): number {
  return b.matchCount - a.matchCount || a.name.localeCompare(b.name);
}

export function resolveMatchGearSnapshot(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): TelemetrySnapshotSummary | undefined {
  if (
    match.snapshotConfidence === 'noMatch' ||
    match.snapshotConfidence === 'notFound'
  ) {
    return undefined;
  }

  const primary = match.snapshotId ? snapshots[match.snapshotId] : undefined;
  const original = match.originalSnapshotId
    ? snapshots[match.originalSnapshotId]
    : undefined;

  if (!original) return primary;
  if (!primary) return original;

  // Merge per-slot so pre-merge records preserve exact weapons/perks, Power, and Exotic Armor while falling back to snapshotId for omitted slots
  return {
    id: primary.id,
    name: primary.name,
    isFocused: primary.isFocused,
    focusedAt: primary.focusedAt,
    kinetic: original.kinetic ?? primary.kinetic,
    energy: original.energy ?? primary.energy,
    power: original.power ?? primary.power,
    exoticArmor: original.exoticArmor ?? primary.exoticArmor,
    subclass: original.subclass ?? primary.subclass,
  };
}

function getSnapshotWeaponSlots(
  snapshot?: TelemetrySnapshotSummary,
): Array<{ slot: TelemetryWeaponSlot; weapon: TelemetryWeaponSummary }> {
  if (!snapshot) {
    return [];
  }
  const entries: Array<{
    slot: TelemetryWeaponSlot;
    weapon: TelemetryWeaponSummary;
  }> = [];
  for (const slot of WEAPON_SLOTS) {
    const weapon = snapshot[slot];
    if (weapon) {
      entries.push({ slot, weapon });
    }
  }
  return entries;
}

function normalizeIntrinsicFrame(
  frame?: TelemetryIntrinsicFrame,
): ResolvedIntrinsicFrame | undefined {
  const name = frame?.name?.trim();
  if (frame && name && frame.hash > 0n) {
    return { hash: String(frame.hash), name, icon: frame.icon };
  }
}

function normalizeWeaponSummary(
  hash: string,
  primary?: TelemetryWeaponSummary,
  secondary?: TelemetryWeaponSummary,
  slotHint?: TelemetryWeaponSlot,
): ResolvedWeaponSlot {
  const traitPerks = normalizeWeaponTraitPerks(
    primary?.traitPerks ?? secondary?.traitPerks,
  );
  const instanceId =
    primary?.instanceId?.trim() || secondary?.instanceId?.trim() || undefined;
  const tierType = primary?.tierType || secondary?.tierType || 0;
  const canCompareFrame = tierType > 0 && tierType < EXOTIC_TIER_TYPE;
  return {
    itemHash: hash,
    name:
      primary?.name?.trim() || secondary?.name?.trim() || FALLBACK_WEAPON_NAME,
    icon: primary?.icon || secondary?.icon,
    itemTypeDisplayName:
      primary?.itemTypeDisplayName?.trim() ||
      secondary?.itemTypeDisplayName?.trim() ||
      undefined,
    tierType,
    slot:
      slotHint ??
      resolveBucketWeaponSlot(primary?.bucketHash) ??
      resolveBucketWeaponSlot(secondary?.bucketHash),
    instanceId,
    traitPerks,
    rollKey: buildWeaponRollKey(hash, instanceId, traitPerks),
    intrinsicFrame: canCompareFrame
      ? (normalizeIntrinsicFrame(primary?.intrinsicFrame) ??
        normalizeIntrinsicFrame(secondary?.intrinsicFrame))
      : undefined,
  };
}

export function resolveEquippedMatchWeapons(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): ResolvedWeaponSlot[] | undefined {
  const snapshotSlots = getSnapshotWeaponSlots(
    resolveMatchGearSnapshot(match, snapshots),
  );

  if (snapshotSlots.length === 0) {
    return undefined;
  }

  const seen = new Set<string>();
  const resolved: ResolvedWeaponSlot[] = [];
  for (const { slot, weapon } of snapshotSlots) {
    const hash = String(weapon.itemHash);
    if (!isValidHash(hash) || seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    resolved.push(normalizeWeaponSummary(hash, weapon, weapons[hash], slot));
  }
  return resolved;
}

function resolveWeaponsFromKills(
  match: TelemetryMatch,
  weapons: Record<string, TelemetryWeaponSummary>,
): ResolvedWeaponSlot[] {
  const resolved: ResolvedWeaponSlot[] = [];
  for (const [hash, kills] of Object.entries(match.weaponKills ?? {})) {
    const meta = kills > 0 && isValidHash(hash) ? weapons[hash] : undefined;
    if (meta) {
      resolved.push(normalizeWeaponSummary(hash, meta));
    }
  }
  return resolved;
}

export function resolveMatchWeapons(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): ResolvedWeaponSlot[] {
  return (
    resolveEquippedMatchWeapons(match, snapshots, weapons) ??
    resolveWeaponsFromKills(match, weapons)
  );
}

export function getWeaponsInFrameScope(
  equipped: readonly ResolvedWeaponSlot[],
  filters: GearFilterSelection,
  slot?: TelemetryWeaponSlot,
): readonly ResolvedWeaponSlot[] {
  if (slot) {
    return equipped.filter((item) => item.slot === slot);
  }
  if (!filters.kineticType && !filters.energyType && !filters.powerType) {
    return equipped;
  }
  return equipped.filter((item) => {
    const type = item.slot && getSlotFilterPair(filters, item.slot).weaponType;
    return Boolean(type && type === item.itemTypeDisplayName);
  });
}

function recordIntrinsicFrames(
  frames: Map<string, MetricsIntrinsicFrameOption>,
  equipped: readonly ResolvedWeaponSlot[],
): void {
  const seen = new Set<string>();
  for (const { intrinsicFrame, name } of equipped) {
    if (!intrinsicFrame) {
      continue;
    }
    const { hash } = intrinsicFrame;
    const entry = frames.get(hash) ?? {
      ...intrinsicFrame,
      matchCount: 0,
      weaponNames: new Set<string>(),
    };
    if (!seen.has(hash)) {
      entry.matchCount += 1;
      seen.add(hash);
    }
    if (name !== FALLBACK_WEAPON_NAME) {
      entry.weaponNames.add(name);
    }
    entry.icon ||= intrinsicFrame.icon;
    frames.set(hash, entry);
  }
}

function recordWeaponInSlot(
  accumulator: SlotAccumulator,
  item: ResolvedWeaponSlot,
  killsInMatch: number,
  seenTypes: Set<string>,
): void {
  const existing = accumulator.weapons.get(item.itemHash);
  if (existing) {
    existing.matchCount += 1;
    existing.kills += killsInMatch;
    existing.icon ||= item.icon;
    existing.itemTypeDisplayName ||= item.itemTypeDisplayName;
    if (existing.tierType === 0 && item.tierType > 0) {
      existing.tierType = item.tierType;
    }
  } else {
    accumulator.weapons.set(item.itemHash, {
      ...item,
      matchCount: 1,
      kills: killsInMatch,
    });
  }

  if (item.itemTypeDisplayName) {
    seenTypes.add(item.itemTypeDisplayName);
  }
}

function recordExoticArmor(
  exoticMap: Map<string, MetricsGearExoticArmorOption>,
  exotic: TelemetrySnapshotSummary['exoticArmor'],
): void {
  if (!exotic) {
    return;
  }
  const hash = String(exotic.itemHash);
  if (!isValidHash(hash)) {
    return;
  }
  const existing = exoticMap.get(hash);
  if (existing) {
    existing.matchCount += 1;
    return;
  }
  exoticMap.set(hash, {
    itemHash: hash,
    name: exotic.name?.trim() || FALLBACK_EXOTIC_ARMOR_NAME,
    icon: exotic.icon,
    itemTypeDisplayName: exotic.itemTypeDisplayName?.trim() || undefined,
    tierType: exotic.tierType || EXOTIC_TIER_TYPE,
    matchCount: 1,
  });
}

function finalizeWeaponTypes(
  typeCounts: ReadonlyMap<string, number>,
): MetricsGearWeaponTypeOption[] {
  return [...typeCounts]
    .map(([name, matchCount]) => ({ name, matchCount }))
    .sort(compareByMatchCountAndName);
}

function finalizeSlotOptions(
  accumulator: SlotAccumulator,
): MetricsGearSlotOptions {
  const weapons = [...accumulator.weapons.values()].sort(
    (a, b) =>
      b.matchCount - a.matchCount ||
      b.kills - a.kills ||
      a.name.localeCompare(b.name),
  );
  const weaponTypes = finalizeWeaponTypes(accumulator.weaponTypes);

  return {
    weapons,
    weaponTypes,
    weaponHashes: new Set(weapons.map((item) => item.itemHash)),
    weaponTypeNames: new Set(weaponTypes.map((item) => item.name)),
    frames: [...accumulator.frames.values()].sort(compareByMatchCountAndName),
    frameHashes: new Set(accumulator.frames.keys()),
  };
}

interface TraitPerkAccumulator {
  name: string;
  icon?: string;
  matchCount: number;
  weaponHashes: Set<string>;
}

function finalizeTraitPerks(
  perkMap: Map<string, TraitPerkAccumulator>,
): MetricsGearTraitPerkOption[] {
  return [...perkMap.values()]
    .map((entry) => ({
      name: entry.name,
      icon: entry.icon,
      matchCount: entry.matchCount,
      weaponCount: entry.weaponHashes.size,
    }))
    .sort(compareByMatchCountAndName);
}

function finalizeWeaponRolls(
  rollMap: Map<string, MetricsGearWeaponRollOption>,
): MetricsGearWeaponRollOption[] {
  return [...rollMap.values()].sort(
    (a, b) =>
      b.matchCount - a.matchCount ||
      a.weaponName.localeCompare(b.weaponName) ||
      a.rollKey.localeCompare(b.rollKey),
  );
}

function recordWeaponPerksAndRoll(
  item: ResolvedWeaponSlot,
  perkMap: Map<string, TraitPerkAccumulator>,
  seenPerkKeysInMatch: Set<string>,
  rollMap: Map<string, MetricsGearWeaponRollOption>,
  seenRollKeysInMatch: Set<string>,
): void {
  for (const perk of item.traitPerks) {
    const key = normalizeTraitPerkNameKey(perk.name);
    if (!key) {
      continue;
    }
    let entry = perkMap.get(key);
    if (!entry) {
      entry = {
        name: perk.name,
        icon: perk.icon,
        matchCount: 0,
        weaponHashes: new Set(),
      };
      perkMap.set(key, entry);
    }
    entry.icon ||= perk.icon;
    entry.weaponHashes.add(item.itemHash);
    if (!seenPerkKeysInMatch.has(key)) {
      seenPerkKeysInMatch.add(key);
      entry.matchCount += 1;
    }
  }

  if (item.rollKey && item.slot && !seenRollKeysInMatch.has(item.rollKey)) {
    seenRollKeysInMatch.add(item.rollKey);
    const existing = rollMap.get(item.rollKey);
    if (existing) {
      existing.matchCount += 1;
    } else {
      rollMap.set(item.rollKey, {
        rollKey: item.rollKey,
        weaponHash: item.itemHash,
        weaponName: item.name,
        slot: item.slot,
        traitPerks: item.traitPerks,
        matchCount: 1,
      });
    }
  }
}

export function extractMetricsGearFilterOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): MetricsGearFilterOptions {
  const accumulators: Record<TelemetryWeaponSlot, SlotAccumulator> = {
    kinetic: { weapons: new Map(), weaponTypes: new Map(), frames: new Map() },
    energy: { weapons: new Map(), weaponTypes: new Map(), frames: new Map() },
    power: { weapons: new Map(), weaponTypes: new Map(), frames: new Map() },
  };
  const exoticMap = new Map<string, MetricsGearExoticArmorOption>();
  const frameMap = new Map<string, MetricsIntrinsicFrameOption>();
  const perkMap = new Map<string, TraitPerkAccumulator>();
  const rollMap = new Map<string, MetricsGearWeaponRollOption>();

  for (const match of matches) {
    const seenTypesBySlot: Record<TelemetryWeaponSlot, Set<string>> = {
      kinetic: new Set(),
      energy: new Set(),
      power: new Set(),
    };
    const seenPerkHashes = new Set<string>();
    const seenRollKeys = new Set<string>();

    const equipped = resolveEquippedMatchWeapons(match, snapshots, weapons);
    if (equipped) {
      recordIntrinsicFrames(frameMap, equipped);
      for (const item of equipped) {
        if (item.slot && item.intrinsicFrame) {
          recordIntrinsicFrames(accumulators[item.slot].frames, [item]);
        }
      }
    }
    for (const item of equipped ?? resolveWeaponsFromKills(match, weapons)) {
      if (!item.slot) {
        continue;
      }
      const killsInMatch = Math.max(0, match.weaponKills?.[item.itemHash] ?? 0);
      recordWeaponInSlot(
        accumulators[item.slot],
        item,
        killsInMatch,
        seenTypesBySlot[item.slot],
      );
      recordWeaponPerksAndRoll(
        item,
        perkMap,
        seenPerkHashes,
        rollMap,
        seenRollKeys,
      );
    }

    for (const slot of WEAPON_SLOTS) {
      for (const typeName of seenTypesBySlot[slot]) {
        const counts = accumulators[slot].weaponTypes;
        counts.set(typeName, (counts.get(typeName) ?? 0) + 1);
      }
    }

    recordExoticArmor(
      exoticMap,
      resolveMatchGearSnapshot(match, snapshots)?.exoticArmor,
    );
  }

  const exoticArmor = [...exoticMap.values()].sort(compareByMatchCountAndName);
  const traitPerks = finalizeTraitPerks(perkMap);
  const weaponRolls = finalizeWeaponRolls(rollMap);

  return {
    kinetic: finalizeSlotOptions(accumulators.kinetic),
    energy: finalizeSlotOptions(accumulators.energy),
    power: finalizeSlotOptions(accumulators.power),
    intrinsicFrames: [...frameMap.values()].sort(compareByMatchCountAndName),
    intrinsicFrameHashes: new Set(frameMap.keys()),
    exoticArmor,
    exoticArmorHashes: new Set(exoticArmor.map((item) => item.itemHash)),
    traitPerks,
    traitPerkNames: new Set(traitPerks.map((item) => item.name)),
    weaponRolls,
    weaponRollKeys: new Set(weaponRolls.map((item) => item.rollKey)),
  };
}

function matchesSlotWeaponFilter(
  matchWeapons: readonly ResolvedWeaponSlot[],
  slot: TelemetryWeaponSlot,
  { weapon, weaponType }: SlotFilterPair,
): boolean {
  if (!weapon && !weaponType) {
    return true;
  }
  return matchWeapons.some((item) => {
    if (item.slot !== slot) {
      return false;
    }
    return weapon
      ? item.itemHash === weapon
      : item.itemTypeDisplayName === weaponType;
  });
}

export function getWeaponsInPerkScope(
  matchWeapons: readonly ResolvedWeaponSlot[],
  filters: GearFilterSelection,
): ResolvedWeaponSlot[] {
  if (!hasAnyWeaponFilter(filters)) {
    return [...matchWeapons];
  }

  return matchWeapons.filter((item) => {
    if (!item.slot) {
      return false;
    }
    const { weapon, weaponType } = getSlotFilterPair(filters, item.slot);
    if (!weapon && !weaponType) {
      return false;
    }
    return weapon
      ? item.itemHash === weapon
      : item.itemTypeDisplayName === weaponType;
  });
}

export function filterTelemetryMatchesByGear(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
): TelemetryMatch[] {
  if (!hasActiveGearFilter(filters)) {
    return [...matches];
  }

  const checkWeapons = hasAnyWeaponFilter(filters);
  const checkPerksOrRoll = Boolean(filters.traitPerk || filters.weaponRoll);
  const frameFilters = getGearFrameFilters(filters);

  return matches.filter((match) => {
    if (checkWeapons || checkPerksOrRoll || frameFilters.length > 0) {
      const equipped = resolveEquippedMatchWeapons(match, snapshots, weapons);
      if (
        !frameFilters.every(({ slot, hash }) =>
          getWeaponsInFrameScope(equipped ?? [], filters, slot).some(
            (item) => item.intrinsicFrame?.hash === hash,
          ),
        )
      ) {
        return false;
      }
      const matchWeapons = equipped ?? resolveWeaponsFromKills(match, weapons);
      if (checkWeapons) {
        const matchesAllSlots = WEAPON_SLOTS.every((slot) =>
          matchesSlotWeaponFilter(
            matchWeapons,
            slot,
            getSlotFilterPair(filters, slot),
          ),
        );
        if (!matchesAllSlots) {
          return false;
        }
      }

      if (checkPerksOrRoll) {
        const scopedWeapons = getWeaponsInPerkScope(matchWeapons, filters);
        if (
          filters.weaponRoll &&
          !scopedWeapons.some((item) => item.rollKey === filters.weaponRoll)
        ) {
          return false;
        }
        if (
          filters.traitPerk &&
          !scopedWeapons.some((item) =>
            item.traitPerks.some(
              (perk) =>
                normalizeTraitPerkNameKey(perk.name) ===
                normalizeTraitPerkNameKey(filters.traitPerk),
            ),
          )
        ) {
          return false;
        }
      }
    }

    if (filters.exoticArmor) {
      const exotic = resolveMatchGearSnapshot(match, snapshots)?.exoticArmor;
      if (!exotic || String(exotic.itemHash) !== filters.exoticArmor) {
        return false;
      }
    }

    return true;
  });
}

function scopeIntrinsicFrameOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions,
  slot?: TelemetryWeaponSlot,
): MetricsIntrinsicFrameOption[] {
  const key = slot ? (`${slot}Frame` as const) : 'intrinsicFrame';
  const otherFilters = { ...filters, intrinsicFrame: '', [key]: '' };
  let options = [
    ...(slot ? windowOptions[slot].frames : windowOptions.intrinsicFrames),
  ];

  if (options.length > 0 && hasActiveGearFilter(otherFilters)) {
    const frames = new Map<string, MetricsIntrinsicFrameOption>();
    const scopedMatches = filterTelemetryMatchesByGear(
      matches,
      snapshots,
      weapons,
      otherFilters,
    );
    for (const match of scopedMatches) {
      const equipped = resolveEquippedMatchWeapons(match, snapshots, weapons);
      recordIntrinsicFrames(
        frames,
        getWeaponsInFrameScope(equipped ?? [], otherFilters, slot),
      );
    }
    options = [...frames.values()].sort(compareByMatchCountAndName);
  }

  if (filters[key] && !options.some((item) => item.hash === filters[key])) {
    const fallbackFrames = slot
      ? fallbackOptions[slot].frames
      : fallbackOptions.intrinsicFrames;
    const selected = fallbackFrames.find((item) => item.hash === filters[key]);
    if (selected) {
      options.push({ ...selected, matchCount: 0, weaponNames: new Set() });
    }
  }
  return options;
}

function preserveSelectedSlotOption(
  scoped: MetricsGearSlotOptions,
  all: MetricsGearSlotOptions,
  { weapon, weaponType }: SlotFilterPair,
): MetricsGearSlotOptions {
  const weapons = [...scoped.weapons];
  const weaponTypes = [...scoped.weaponTypes];

  if (weapon && !scoped.weaponHashes.has(weapon)) {
    const fromAll = all.weapons.find((item) => item.itemHash === weapon);
    if (fromAll) {
      weapons.push({ ...fromAll, matchCount: 0, kills: 0 });
    }
  }

  if (weaponType && !weaponTypes.some(({ name }) => name === weaponType)) {
    const fromAll = all.weaponTypes.find((item) => item.name === weaponType);
    if (fromAll) {
      weaponTypes.push({ ...fromAll, matchCount: 0 });
    }
  }

  return {
    ...scoped,
    weapons,
    weaponTypes,
    weaponHashes: new Set(weapons.map((item) => item.itemHash)),
    weaponTypeNames: new Set(weaponTypes.map((item) => item.name)),
  };
}

function scopeLegacyFrameWeaponTypes(
  slot: TelemetryWeaponSlot,
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
): MetricsGearWeaponTypeOption[] {
  const { intrinsicFrame } = filters;
  const candidateMatches = filterTelemetryMatchesByGear(
    matches,
    snapshots,
    weapons,
    { ...filters, intrinsicFrame: '' },
  );
  const typeCounts = new Map<string, number>();
  const typeKey = `${slot}Type` as const;
  for (const match of candidateMatches) {
    const equipped =
      resolveEquippedMatchWeapons(match, snapshots, weapons) ?? [];
    const name = equipped.find(
      (weapon) => weapon.slot === slot,
    )?.itemTypeDisplayName;
    if (
      name &&
      getWeaponsInFrameScope(equipped, { ...filters, [typeKey]: name }).some(
        (weapon) => weapon.intrinsicFrame?.hash === intrinsicFrame,
      )
    ) {
      typeCounts.set(name, (typeCounts.get(name) ?? 0) + 1);
    }
  }
  return finalizeWeaponTypes(typeCounts);
}

function scopeSlotOptions(
  slot: TelemetryWeaponSlot,
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions,
): MetricsGearSlotOptions {
  const frames = scopeIntrinsicFrameOptions(
    matches,
    snapshots,
    weapons,
    filters,
    windowOptions,
    fallbackOptions,
    slot,
  );
  const frameOptions = {
    frames,
    frameHashes: new Set(frames.map(({ hash }) => hash)),
  };
  const otherFilters = {
    ...clearSlotFilter(filters, slot),
    weaponRoll: '',
  };
  if (!hasActiveGearFilter(otherFilters)) {
    return preserveSelectedSlotOption(
      { ...windowOptions[slot], ...frameOptions },
      fallbackOptions[slot],
      getSlotFilterPair(filters, slot),
    );
  }

  const scopedMatches = filterTelemetryMatchesByGear(
    matches,
    snapshots,
    weapons,
    otherFilters,
  );
  const scoped = extractMetricsGearFilterOptions(
    scopedMatches,
    snapshots,
    weapons,
  )[slot];

  const weaponTypes =
    getGearFrameFilters(otherFilters)[0]?.key === 'intrinsicFrame'
      ? scopeLegacyFrameWeaponTypes(
          slot,
          matches,
          snapshots,
          weapons,
          otherFilters,
        )
      : scoped.weaponTypes;
  return preserveSelectedSlotOption(
    { ...scoped, ...frameOptions, weaponTypes },
    fallbackOptions[slot],
    getSlotFilterPair(filters, slot),
  );
}

function preserveSelectedExoticOption(
  scoped: readonly MetricsGearExoticArmorOption[],
  fallbackExotics: readonly MetricsGearExoticArmorOption[],
  selectedExotic: string,
): MetricsGearExoticArmorOption[] {
  const result = [...scoped];
  if (
    selectedExotic &&
    !result.some((item) => item.itemHash === selectedExotic)
  ) {
    const fromAll = fallbackExotics.find(
      (item) => item.itemHash === selectedExotic,
    );
    if (fromAll) {
      result.push({ ...fromAll, matchCount: 0 });
    }
  }
  return result;
}

function scopeExoticArmorOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
  windowExotics: readonly MetricsGearExoticArmorOption[],
  fallbackExotics: readonly MetricsGearExoticArmorOption[],
): MetricsGearExoticArmorOption[] {
  const nonExoticFilters: GearFilterSelection = {
    ...filters,
    exoticArmor: '',
  };
  if (!hasActiveGearFilter(nonExoticFilters)) {
    return preserveSelectedExoticOption(
      windowExotics,
      fallbackExotics,
      filters.exoticArmor,
    );
  }

  const weaponMatches = filterTelemetryMatchesByGear(
    matches,
    snapshots,
    weapons,
    nonExoticFilters,
  );
  const scoped = extractMetricsGearFilterOptions(
    weaponMatches,
    snapshots,
    weapons,
  ).exoticArmor;

  return preserveSelectedExoticOption(
    scoped,
    fallbackExotics,
    filters.exoticArmor,
  );
}

function preserveSelectedTraitPerkOption(
  scoped: readonly MetricsGearTraitPerkOption[],
  fallbackPerks: readonly MetricsGearTraitPerkOption[],
  selectedPerk: string,
): MetricsGearTraitPerkOption[] {
  const result = [...scoped];
  if (selectedPerk && !result.some((item) => item.name === selectedPerk)) {
    const fromAll = fallbackPerks.find((item) => item.name === selectedPerk);
    if (fromAll) {
      result.push({ ...fromAll, matchCount: 0 });
    }
  }
  return result;
}

function preserveSelectedWeaponRollOption(
  scoped: readonly MetricsGearWeaponRollOption[],
  fallbackRolls: readonly MetricsGearWeaponRollOption[],
  selectedRoll: string,
): MetricsGearWeaponRollOption[] {
  const result = [...scoped];
  if (selectedRoll && !result.some((item) => item.rollKey === selectedRoll)) {
    const fromAll = fallbackRolls.find((item) => item.rollKey === selectedRoll);
    if (fromAll) {
      result.push({ ...fromAll, matchCount: 0 });
    }
  }
  return result;
}

function scopeTraitPerksAndRolls(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions,
): {
  traitPerks: MetricsGearTraitPerkOption[];
  weaponRolls: MetricsGearWeaponRollOption[];
} {
  const baseFilters: GearFilterSelection = {
    ...filters,
    traitPerk: '',
    weaponRoll: '',
  };

  if (!hasActiveGearFilter(baseFilters)) {
    return {
      traitPerks: preserveSelectedTraitPerkOption(
        windowOptions.traitPerks,
        fallbackOptions.traitPerks,
        filters.traitPerk,
      ),
      weaponRolls: preserveSelectedWeaponRollOption(
        windowOptions.weaponRolls,
        fallbackOptions.weaponRolls,
        filters.weaponRoll,
      ),
    };
  }

  const scopedMatches = filterTelemetryMatchesByGear(
    matches,
    snapshots,
    weapons,
    baseFilters,
  );
  const perkMap = new Map<string, TraitPerkAccumulator>();
  const rollMap = new Map<string, MetricsGearWeaponRollOption>();

  for (const match of scopedMatches) {
    const seenPerks = new Set<string>();
    const seenRolls = new Set<string>();
    const scopedWeapons = getWeaponsInPerkScope(
      resolveMatchWeapons(match, snapshots, weapons),
      baseFilters,
    );
    for (const item of scopedWeapons) {
      recordWeaponPerksAndRoll(item, perkMap, seenPerks, rollMap, seenRolls);
    }
  }

  return {
    traitPerks: preserveSelectedTraitPerkOption(
      finalizeTraitPerks(perkMap),
      fallbackOptions.traitPerks,
      filters.traitPerk,
    ),
    weaponRolls: preserveSelectedWeaponRollOption(
      finalizeWeaponRolls(rollMap),
      fallbackOptions.weaponRolls,
      filters.weaponRoll,
    ),
  };
}

export function getScopedMetricsGearFilterOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: GearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions = windowOptions,
): MetricsGearFilterOptions {
  if (!hasActiveGearFilter(filters)) {
    return windowOptions;
  }

  const intrinsicFrames = filters.intrinsicFrame
    ? scopeIntrinsicFrameOptions(
        matches,
        snapshots,
        weapons,
        filters,
        windowOptions,
        fallbackOptions,
      )
    : windowOptions.intrinsicFrames;
  const exoticArmor = scopeExoticArmorOptions(
    matches,
    snapshots,
    weapons,
    filters,
    windowOptions.exoticArmor,
    fallbackOptions.exoticArmor,
  );
  const { traitPerks, weaponRolls } = scopeTraitPerksAndRolls(
    matches,
    snapshots,
    weapons,
    filters,
    windowOptions,
    fallbackOptions,
  );

  return {
    intrinsicFrames,
    intrinsicFrameHashes: new Set(intrinsicFrames.map(({ hash }) => hash)),
    kinetic: scopeSlotOptions(
      'kinetic',
      matches,
      snapshots,
      weapons,
      filters,
      windowOptions,
      fallbackOptions,
    ),
    energy: scopeSlotOptions(
      'energy',
      matches,
      snapshots,
      weapons,
      filters,
      windowOptions,
      fallbackOptions,
    ),
    power: scopeSlotOptions(
      'power',
      matches,
      snapshots,
      weapons,
      filters,
      windowOptions,
      fallbackOptions,
    ),
    exoticArmor,
    exoticArmorHashes: new Set(exoticArmor.map((item) => item.itemHash)),
    traitPerks,
    traitPerkNames: new Set(traitPerks.map((item) => item.name)),
    weaponRolls,
    weaponRollKeys: new Set(weaponRolls.map((item) => item.rollKey)),
  };
}

function buildSnapshotWeaponFallbackMap(
  snapshots?: Record<string, TelemetrySnapshotSummary>,
): Map<string, TelemetryWeaponSummary> {
  const map = new Map<string, TelemetryWeaponSummary>();
  if (!snapshots) {
    return map;
  }
  for (const snap of Object.values(snapshots)) {
    for (const { weapon } of getSnapshotWeaponSlots(snap)) {
      const hash = String(weapon.itemHash);
      if (isValidHash(hash) && !map.has(hash)) {
        map.set(hash, weapon);
      }
    }
  }
  return map;
}

function selectVisibleKillShareWeapons<T extends { itemHash: string }>(
  sortedEntries: readonly T[],
  maxWeapons: number,
  highlightedHashes: readonly string[],
): T[] {
  if (sortedEntries.length <= maxWeapons) {
    return [...sortedEntries];
  }

  const highlightedSet = new Set(highlightedHashes.filter(Boolean));
  if (highlightedSet.size === 0) {
    return sortedEntries.slice(0, maxWeapons);
  }

  const pinned = sortedEntries
    .filter((entry) => highlightedSet.has(entry.itemHash))
    .slice(0, maxWeapons);
  const pinnedSet = new Set(pinned.map((entry) => entry.itemHash));
  const topOthers = sortedEntries
    .filter((entry) => !pinnedSet.has(entry.itemHash))
    .slice(0, maxWeapons - pinned.length);

  const chosen = new Set([
    ...pinned.map((entry) => entry.itemHash),
    ...topOthers.map((entry) => entry.itemHash),
  ]);
  return sortedEntries.filter((entry) => chosen.has(entry.itemHash));
}

export function buildTelemetryKillBreakdown(
  matches: readonly TelemetryMatch[],
  weapons: Record<string, TelemetryWeaponSummary> | undefined,
  snapshots?: Record<string, TelemetrySnapshotSummary>,
  options?: TelemetryKillBreakdownOptions,
): SessionKillBreakdown | undefined {
  let totalKills = 0;
  let totalWeaponKills = 0;
  const weaponCounts = new Map<string, number>();

  for (const match of matches) {
    totalKills += match.kills;
    for (const [hash, kills] of Object.entries(match.weaponKills ?? {})) {
      if (kills <= 0 || !isValidHash(hash)) {
        continue;
      }
      weaponCounts.set(hash, (weaponCounts.get(hash) ?? 0) + kills);
      totalWeaponKills += kills;
    }
  }

  if (totalKills <= 0) {
    return undefined;
  }

  const hasWeaponTelemetry =
    options?.hasWeaponTelemetry ??
    (weapons !== undefined && Object.keys(weapons).length > 0);
  if (totalWeaponKills === 0 && !hasWeaponTelemetry) {
    return undefined;
  }

  const snapshotFallback = buildSnapshotWeaponFallbackMap(snapshots);
  const sortedEntries = [...weaponCounts.entries()]
    .map(([hash, kills]) => {
      const meta = normalizeWeaponSummary(
        hash,
        weapons?.[hash],
        snapshotFallback.get(hash),
      );
      return {
        itemHash: hash,
        name: meta.name,
        icon: meta.icon,
        tierType: meta.tierType,
        kills,
      };
    })
    .sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name));

  const maxWeapons = Math.max(
    1,
    options?.maxWeapons ?? MAX_TELEMETRY_KILL_SHARE_WEAPONS,
  );
  const visible = selectVisibleKillShareWeapons(
    sortedEntries,
    maxWeapons,
    options?.highlightedWeaponHashes ?? [],
  );
  const visibleWeaponKills = visible.reduce((sum, item) => sum + item.kills, 0);

  return {
    totalKills,
    weapons: visible,
    otherWeaponKills: Math.max(0, totalWeaponKills - visibleWeaponKills),
    abilityKills: Math.max(0, totalKills - totalWeaponKills),
  };
}
