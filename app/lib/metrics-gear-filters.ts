import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import {
  type NormalizedTraitPerk,
  buildWeaponRollKey,
  normalizeTraitPerkNameKey,
  normalizeWeaponTraitPerks,
} from '~/lib/metrics-perk-insights';
import {
  METRICS_ENERGY_PARAM,
  METRICS_ENERGY_TYPE_PARAM,
  METRICS_EXOTIC_ARMOR_PARAM,
  METRICS_KINETIC_PARAM,
  METRICS_KINETIC_TYPE_PARAM,
  METRICS_POWER_PARAM,
  METRICS_POWER_TYPE_PARAM,
  METRICS_TRAIT_PERK_PARAM,
  METRICS_WEAPON_ROLL_PARAM,
} from '~/lib/query-params';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

export const MAX_TELEMETRY_KILL_SHARE_WEAPONS = 8;

const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
const FALLBACK_EXOTIC_ARMOR_NAME = 'Unknown Exotic Armor';

export type TelemetryWeaponSlot = 'kinetic' | 'energy' | 'power';

const WEAPON_SLOTS: readonly TelemetryWeaponSlot[] = [
  'kinetic',
  'energy',
  'power',
];

const BUCKET_HASH_TO_SLOT: ReadonlyMap<number, TelemetryWeaponSlot> = new Map([
  [KineticBucket, 'kinetic'],
  [EnergyBucket, 'energy'],
  [PowerBucket, 'power'],
]);

export interface MetricsGearFilterSelection {
  kinetic: string;
  kineticType: string;
  energy: string;
  energyType: string;
  power: string;
  powerType: string;
  exoticArmor: string;
  traitPerk: string;
  weaponRoll: string;
}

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
}

export interface MetricsGearFilterOptions {
  kinetic: MetricsGearSlotOptions;
  energy: MetricsGearSlotOptions;
  power: MetricsGearSlotOptions;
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
}

interface SlotAccumulator {
  weapons: Map<string, MetricsGearWeaponOption>;
  weaponTypes: Map<string, number>;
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
  filters: MetricsGearFilterSelection,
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
  filters: MetricsGearFilterSelection,
  slot: TelemetryWeaponSlot,
): MetricsGearFilterSelection {
  if (slot === 'kinetic') {
    return { ...filters, kinetic: '', kineticType: '' };
  }
  if (slot === 'energy') {
    return { ...filters, energy: '', energyType: '' };
  }
  return { ...filters, power: '', powerType: '' };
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
  return {
    itemHash: hash,
    name:
      primary?.name?.trim() || secondary?.name?.trim() || FALLBACK_WEAPON_NAME,
    icon: primary?.icon || secondary?.icon,
    itemTypeDisplayName:
      primary?.itemTypeDisplayName?.trim() ||
      secondary?.itemTypeDisplayName?.trim() ||
      undefined,
    tierType: primary?.tierType || secondary?.tierType || 0,
    slot:
      slotHint ??
      resolveBucketWeaponSlot(primary?.bucketHash) ??
      resolveBucketWeaponSlot(secondary?.bucketHash),
    instanceId,
    traitPerks,
    rollKey: buildWeaponRollKey(hash, instanceId, traitPerks),
  };
}

export function resolveMatchWeapons(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): ResolvedWeaponSlot[] {
  const snapshotSlots = getSnapshotWeaponSlots(
    resolveMatchGearSnapshot(match, snapshots),
  );

  if (snapshotSlots.length > 0) {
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

  const resolved: ResolvedWeaponSlot[] = [];
  for (const [hash, kills] of Object.entries(match.weaponKills ?? {})) {
    const meta = kills > 0 && isValidHash(hash) ? weapons[hash] : undefined;
    if (meta) {
      resolved.push(normalizeWeaponSummary(hash, meta));
    }
  }
  return resolved;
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

function finalizeSlotOptions(
  accumulator: SlotAccumulator,
): MetricsGearSlotOptions {
  const weapons = [...accumulator.weapons.values()].sort(
    (a, b) =>
      b.matchCount - a.matchCount ||
      b.kills - a.kills ||
      a.name.localeCompare(b.name),
  );
  const weaponTypes = [...accumulator.weaponTypes.entries()]
    .map(([name, matchCount]) => ({ name, matchCount }))
    .sort(compareByMatchCountAndName);

  return {
    weapons,
    weaponTypes,
    weaponHashes: new Set(weapons.map((item) => item.itemHash)),
    weaponTypeNames: new Set(weaponTypes.map((item) => item.name)),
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
    kinetic: { weapons: new Map(), weaponTypes: new Map() },
    energy: { weapons: new Map(), weaponTypes: new Map() },
    power: { weapons: new Map(), weaponTypes: new Map() },
  };
  const exoticMap = new Map<string, MetricsGearExoticArmorOption>();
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

    for (const item of resolveMatchWeapons(match, snapshots, weapons)) {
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
    exoticArmor,
    exoticArmorHashes: new Set(exoticArmor.map((item) => item.itemHash)),
    traitPerks,
    traitPerkNames: new Set(traitPerks.map((item) => item.name)),
    weaponRolls,
    weaponRollKeys: new Set(weaponRolls.map((item) => item.rollKey)),
  };
}

function parseSlotFilter(
  searchParams: URLSearchParams,
  weaponParam: string,
  typeParam: string,
  slotOptions: MetricsGearSlotOptions,
): SlotFilterPair {
  const rawWeapon = searchParams.get(weaponParam)?.trim() ?? '';
  const rawType = searchParams.get(typeParam)?.trim() ?? '';

  if (slotOptions.weaponHashes.has(rawWeapon)) {
    return { weapon: rawWeapon, weaponType: '' };
  }
  if (slotOptions.weaponTypeNames.has(rawType)) {
    return { weapon: '', weaponType: rawType };
  }
  return { weapon: '', weaponType: '' };
}

export function parseMetricsGearFilters(
  searchParams: URLSearchParams,
  options: MetricsGearFilterOptions,
): MetricsGearFilterSelection {
  const kinetic = parseSlotFilter(
    searchParams,
    METRICS_KINETIC_PARAM,
    METRICS_KINETIC_TYPE_PARAM,
    options.kinetic,
  );
  const energy = parseSlotFilter(
    searchParams,
    METRICS_ENERGY_PARAM,
    METRICS_ENERGY_TYPE_PARAM,
    options.energy,
  );
  const power = parseSlotFilter(
    searchParams,
    METRICS_POWER_PARAM,
    METRICS_POWER_TYPE_PARAM,
    options.power,
  );
  const rawExotic = searchParams.get(METRICS_EXOTIC_ARMOR_PARAM)?.trim() ?? '';
  const rawPerk = searchParams.get(METRICS_TRAIT_PERK_PARAM)?.trim() ?? '';
  const rawRoll = searchParams.get(METRICS_WEAPON_ROLL_PARAM)?.trim() ?? '';

  const validRoll = options.weaponRollKeys.has(rawRoll) ? rawRoll : '';
  const validPerk =
    !validRoll && options.traitPerkNames.has(rawPerk) ? rawPerk : '';

  return {
    kinetic: kinetic.weapon,
    kineticType: kinetic.weaponType,
    energy: energy.weapon,
    energyType: energy.weaponType,
    power: power.weapon,
    powerType: power.weaponType,
    exoticArmor: options.exoticArmorHashes.has(rawExotic) ? rawExotic : '',
    traitPerk: validPerk,
    weaponRoll: validRoll,
  };
}

function hasAnyWeaponFilter(filters: MetricsGearFilterSelection): boolean {
  return WEAPON_SLOTS.some((slot) => {
    const { weapon, weaponType } = getSlotFilterPair(filters, slot);
    return Boolean(weapon || weaponType);
  });
}

export function hasActiveMetricsGearFilter(
  filters: MetricsGearFilterSelection,
): boolean {
  return (
    Boolean(filters.exoticArmor) ||
    Boolean(filters.traitPerk) ||
    Boolean(filters.weaponRoll) ||
    hasAnyWeaponFilter(filters)
  );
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
  filters: MetricsGearFilterSelection,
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
  filters: MetricsGearFilterSelection,
): TelemetryMatch[] {
  if (!hasActiveMetricsGearFilter(filters)) {
    return [...matches];
  }

  const checkWeapons = hasAnyWeaponFilter(filters);
  const checkPerksOrRoll = Boolean(filters.traitPerk || filters.weaponRoll);

  return matches.filter((match) => {
    if (checkWeapons || checkPerksOrRoll) {
      const matchWeapons = resolveMatchWeapons(match, snapshots, weapons);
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

  if (weaponType && !scoped.weaponTypeNames.has(weaponType)) {
    const fromAll = all.weaponTypes.find((item) => item.name === weaponType);
    if (fromAll) {
      weaponTypes.push({ ...fromAll, matchCount: 0 });
    }
  }

  return {
    weapons,
    weaponTypes,
    weaponHashes: new Set(weapons.map((item) => item.itemHash)),
    weaponTypeNames: new Set(weaponTypes.map((item) => item.name)),
  };
}

function scopeSlotOptions(
  slot: TelemetryWeaponSlot,
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions,
): MetricsGearSlotOptions {
  const otherFilters = {
    ...clearSlotFilter(filters, slot),
    weaponRoll: '',
  };
  if (!hasActiveMetricsGearFilter(otherFilters)) {
    return preserveSelectedSlotOption(
      windowOptions[slot],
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

  return preserveSelectedSlotOption(
    scoped,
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
  filters: MetricsGearFilterSelection,
  windowExotics: readonly MetricsGearExoticArmorOption[],
  fallbackExotics: readonly MetricsGearExoticArmorOption[],
): MetricsGearExoticArmorOption[] {
  const nonExoticFilters: MetricsGearFilterSelection = {
    ...filters,
    exoticArmor: '',
  };
  if (!hasActiveMetricsGearFilter(nonExoticFilters)) {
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
  filters: MetricsGearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions,
): {
  traitPerks: MetricsGearTraitPerkOption[];
  weaponRolls: MetricsGearWeaponRollOption[];
} {
  const baseFilters: MetricsGearFilterSelection = {
    ...filters,
    traitPerk: '',
    weaponRoll: '',
  };

  if (!hasActiveMetricsGearFilter(baseFilters)) {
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
  filters: MetricsGearFilterSelection,
  windowOptions: MetricsGearFilterOptions,
  fallbackOptions: MetricsGearFilterOptions = windowOptions,
): MetricsGearFilterOptions {
  if (!hasActiveMetricsGearFilter(filters)) {
    return windowOptions;
  }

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
