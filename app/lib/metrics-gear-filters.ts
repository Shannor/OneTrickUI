import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import {
  METRICS_ENERGY_PARAM,
  METRICS_ENERGY_TYPE_PARAM,
  METRICS_EXOTIC_ARMOR_PARAM,
  METRICS_KINETIC_PARAM,
  METRICS_KINETIC_TYPE_PARAM,
  METRICS_POWER_PARAM,
  METRICS_POWER_TYPE_PARAM,
} from '~/lib/query-params';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';

export const MAX_TELEMETRY_KILL_SHARE_WEAPONS = 8;

const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
const FALLBACK_EXOTIC_ARMOR_NAME = 'Unknown Exotic Armor';
const EXOTIC_TIER_TYPE = 6;

export type TelemetryWeaponSlot = 'kinetic' | 'energy' | 'power';

export interface MetricsGearFilterSelection {
  kinetic: string;
  kineticType: string;
  energy: string;
  energyType: string;
  power: string;
  powerType: string;
  exoticArmor: string;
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
}

export interface TelemetryKillBreakdownOptions {
  highlightedWeaponHashes?: readonly string[];
  hasWeaponTelemetry?: boolean;
  maxWeapons?: number;
}

interface ResolvedWeaponSlot {
  itemHash: string;
  name: string;
  icon?: string;
  itemTypeDisplayName?: string;
  tierType: number;
  slot?: TelemetryWeaponSlot;
}

interface SnapshotWeaponEntry {
  slot: TelemetryWeaponSlot;
  weapon: TelemetryWeaponSummary;
}

interface SlotAccumulator {
  weapons: Map<string, MetricsGearWeaponOption>;
  weaponTypes: Map<string, number>;
}

function createSlotAccumulator(): SlotAccumulator {
  return {
    weapons: new Map(),
    weaponTypes: new Map(),
  };
}

function resolveBucketWeaponSlot(
  bucketHash?: bigint | number,
): TelemetryWeaponSlot | undefined {
  if (bucketHash == null) {
    return undefined;
  }
  const numeric = Number(bucketHash);
  if (numeric === KineticBucket) return 'kinetic';
  if (numeric === EnergyBucket) return 'energy';
  if (numeric === PowerBucket) return 'power';
  return undefined;
}

function isValidSnapshotConfidence(
  confidence: TelemetryMatch['snapshotConfidence'],
): boolean {
  return confidence !== 'noMatch' && confidence !== 'notFound';
}

export function resolveMatchGearSnapshot(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
): TelemetrySnapshotSummary | undefined {
  if (!isValidSnapshotConfidence(match.snapshotConfidence)) {
    return undefined;
  }
  const primary = match.snapshotId ? snapshots[match.snapshotId] : undefined;
  const original = match.originalSnapshotId
    ? snapshots[match.originalSnapshotId]
    : undefined;

  if (!primary && !original) {
    return undefined;
  }
  if (!original) {
    return primary;
  }
  if (!primary) {
    return original;
  }

  // Merge per-slot so partial pre-merge records (Exotic Armor / Power overrides) retain unchanged Kinetic/Energy slots from snapshotId
  return {
    id: primary.id,
    name: primary.name,
    kinetic: primary.kinetic ?? original.kinetic,
    energy: primary.energy ?? original.energy,
    power: original.power ?? primary.power,
    exoticArmor: original.exoticArmor ?? primary.exoticArmor,
    subclass: primary.subclass ?? original.subclass,
  };
}

function getSnapshotWeaponSlots(
  snapshot?: TelemetrySnapshotSummary,
): SnapshotWeaponEntry[] {
  if (!snapshot) {
    return [];
  }
  const slots: SnapshotWeaponEntry[] = [];
  if (snapshot.kinetic) {
    slots.push({ slot: 'kinetic', weapon: snapshot.kinetic });
  }
  if (snapshot.energy) {
    slots.push({ slot: 'energy', weapon: snapshot.energy });
  }
  if (snapshot.power) {
    slots.push({ slot: 'power', weapon: snapshot.power });
  }
  return slots;
}

function normalizeWeaponSummary(
  hash: string,
  primary?: TelemetryWeaponSummary,
  secondary?: TelemetryWeaponSummary,
  slotHint?: TelemetryWeaponSlot,
): ResolvedWeaponSlot {
  const name =
    primary?.name?.trim() || secondary?.name?.trim() || FALLBACK_WEAPON_NAME;
  const icon = primary?.icon || secondary?.icon;
  const itemTypeDisplayName =
    primary?.itemTypeDisplayName?.trim() ||
    secondary?.itemTypeDisplayName?.trim() ||
    undefined;
  const tierType = primary?.tierType || secondary?.tierType || 0;
  const slot =
    slotHint ??
    resolveBucketWeaponSlot(primary?.bucketHash) ??
    resolveBucketWeaponSlot(secondary?.bucketHash);

  return {
    itemHash: hash,
    name,
    icon,
    itemTypeDisplayName,
    tierType,
    slot,
  };
}

function resolveMatchWeapons(
  match: TelemetryMatch,
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): ResolvedWeaponSlot[] {
  const snapshot = resolveMatchGearSnapshot(match, snapshots);
  const snapshotSlots = getSnapshotWeaponSlots(snapshot);

  if (snapshotSlots.length > 0) {
    const seen = new Set<string>();
    const resolved: ResolvedWeaponSlot[] = [];
    for (const entry of snapshotSlots) {
      const hash = String(entry.weapon.itemHash);
      if (!hash || hash === '0' || seen.has(hash)) {
        continue;
      }
      seen.add(hash);
      resolved.push(
        normalizeWeaponSummary(hash, entry.weapon, weapons[hash], entry.slot),
      );
    }
    return resolved;
  }

  const weaponKills = match.weaponKills;
  if (!weaponKills) {
    return [];
  }

  const resolved: ResolvedWeaponSlot[] = [];
  for (const [hash, kills] of Object.entries(weaponKills)) {
    if (kills <= 0 || !hash || hash === '0') {
      continue;
    }
    const meta = weapons[hash];
    if (!meta) {
      continue;
    }
    resolved.push(normalizeWeaponSummary(hash, meta));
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
    if (!existing.icon && item.icon) {
      existing.icon = item.icon;
    }
    if (!existing.itemTypeDisplayName && item.itemTypeDisplayName) {
      existing.itemTypeDisplayName = item.itemTypeDisplayName;
    }
    if (existing.tierType === 0 && item.tierType > 0) {
      existing.tierType = item.tierType;
    }
  } else {
    accumulator.weapons.set(item.itemHash, {
      itemHash: item.itemHash,
      name: item.name,
      icon: item.icon,
      itemTypeDisplayName: item.itemTypeDisplayName,
      tierType: item.tierType,
      slot: item.slot,
      matchCount: 1,
      kills: killsInMatch,
    });
  }

  if (item.itemTypeDisplayName) {
    seenTypes.add(item.itemTypeDisplayName);
  }
}

function finalizeSlotOptions(
  accumulator: SlotAccumulator,
): MetricsGearSlotOptions {
  const weapons = [...accumulator.weapons.values()].sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.name.localeCompare(b.name);
  });

  const weaponTypes: MetricsGearWeaponTypeOption[] = [
    ...accumulator.weaponTypes.entries(),
  ]
    .map(([name, matchCount]) => ({ name, matchCount }))
    .sort((a, b) => {
      if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
      return a.name.localeCompare(b.name);
    });

  return {
    weapons,
    weaponTypes,
    weaponHashes: new Set(weapons.map((item) => item.itemHash)),
    weaponTypeNames: new Set(weaponTypes.map((item) => item.name)),
  };
}

export function extractMetricsGearFilterOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): MetricsGearFilterOptions {
  const kineticAcc = createSlotAccumulator();
  const energyAcc = createSlotAccumulator();
  const powerAcc = createSlotAccumulator();
  const exoticMap = new Map<string, MetricsGearExoticArmorOption>();

  for (const match of matches) {
    const matchWeapons = resolveMatchWeapons(match, snapshots, weapons);
    const kineticTypes = new Set<string>();
    const energyTypes = new Set<string>();
    const powerTypes = new Set<string>();

    for (const item of matchWeapons) {
      const killsInMatch = Math.max(0, match.weaponKills?.[item.itemHash] ?? 0);
      if (item.slot === 'kinetic') {
        recordWeaponInSlot(kineticAcc, item, killsInMatch, kineticTypes);
      } else if (item.slot === 'energy') {
        recordWeaponInSlot(energyAcc, item, killsInMatch, energyTypes);
      } else if (item.slot === 'power') {
        recordWeaponInSlot(powerAcc, item, killsInMatch, powerTypes);
      }
    }

    for (const typeName of kineticTypes) {
      kineticAcc.weaponTypes.set(
        typeName,
        (kineticAcc.weaponTypes.get(typeName) ?? 0) + 1,
      );
    }
    for (const typeName of energyTypes) {
      energyAcc.weaponTypes.set(
        typeName,
        (energyAcc.weaponTypes.get(typeName) ?? 0) + 1,
      );
    }
    for (const typeName of powerTypes) {
      powerAcc.weaponTypes.set(
        typeName,
        (powerAcc.weaponTypes.get(typeName) ?? 0) + 1,
      );
    }

    const exoticSnap = resolveMatchGearSnapshot(match, snapshots);
    const exotic = exoticSnap?.exoticArmor;
    if (exotic) {
      const hash = String(exotic.itemHash);
      if (hash && hash !== '0') {
        const existing = exoticMap.get(hash);
        if (existing) {
          existing.matchCount += 1;
        } else {
          exoticMap.set(hash, {
            itemHash: hash,
            name: exotic.name?.trim() || FALLBACK_EXOTIC_ARMOR_NAME,
            icon: exotic.icon,
            itemTypeDisplayName:
              exotic.itemTypeDisplayName?.trim() || undefined,
            tierType: exotic.tierType || EXOTIC_TIER_TYPE,
            matchCount: 1,
          });
        }
      }
    }
  }

  const exoticArmor = [...exoticMap.values()].sort((a, b) => {
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return a.name.localeCompare(b.name);
  });

  return {
    kinetic: finalizeSlotOptions(kineticAcc),
    energy: finalizeSlotOptions(energyAcc),
    power: finalizeSlotOptions(powerAcc),
    exoticArmor,
    exoticArmorHashes: new Set(exoticArmor.map((item) => item.itemHash)),
  };
}

export function parseMetricsGearFilters(
  searchParams: URLSearchParams,
  options: MetricsGearFilterOptions,
): MetricsGearFilterSelection {
  const rawKinetic = searchParams.get(METRICS_KINETIC_PARAM)?.trim() ?? '';
  const rawKineticType =
    searchParams.get(METRICS_KINETIC_TYPE_PARAM)?.trim() ?? '';
  const rawEnergy = searchParams.get(METRICS_ENERGY_PARAM)?.trim() ?? '';
  const rawEnergyType =
    searchParams.get(METRICS_ENERGY_TYPE_PARAM)?.trim() ?? '';
  const rawPower = searchParams.get(METRICS_POWER_PARAM)?.trim() ?? '';
  const rawPowerType = searchParams.get(METRICS_POWER_TYPE_PARAM)?.trim() ?? '';
  const rawExotic = searchParams.get(METRICS_EXOTIC_ARMOR_PARAM)?.trim() ?? '';

  const kinetic = options.kinetic.weaponHashes.has(rawKinetic)
    ? rawKinetic
    : '';
  const kineticType =
    !kinetic && options.kinetic.weaponTypeNames.has(rawKineticType)
      ? rawKineticType
      : '';

  const energy = options.energy.weaponHashes.has(rawEnergy) ? rawEnergy : '';
  const energyType =
    !energy && options.energy.weaponTypeNames.has(rawEnergyType)
      ? rawEnergyType
      : '';

  const power = options.power.weaponHashes.has(rawPower) ? rawPower : '';
  const powerType =
    !power && options.power.weaponTypeNames.has(rawPowerType)
      ? rawPowerType
      : '';

  return {
    kinetic,
    kineticType,
    energy,
    energyType,
    power,
    powerType,
    exoticArmor: options.exoticArmorHashes.has(rawExotic) ? rawExotic : '',
  };
}

export function hasActiveMetricsGearFilter(
  filters: MetricsGearFilterSelection,
): boolean {
  return Boolean(
    filters.kinetic ||
    filters.kineticType ||
    filters.energy ||
    filters.energyType ||
    filters.power ||
    filters.powerType ||
    filters.exoticArmor,
  );
}

function matchesSlotWeaponFilter(
  matchWeapons: readonly ResolvedWeaponSlot[],
  slot: TelemetryWeaponSlot,
  weaponHash: string,
  weaponType: string,
): boolean {
  if (!weaponHash && !weaponType) {
    return true;
  }
  return matchWeapons.some((item) => {
    if (item.slot !== slot) {
      return false;
    }
    if (weaponHash) {
      return item.itemHash === weaponHash;
    }
    return item.itemTypeDisplayName === weaponType;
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

  const needsWeapons = Boolean(
    filters.kinetic ||
    filters.kineticType ||
    filters.energy ||
    filters.energyType ||
    filters.power ||
    filters.powerType,
  );

  return matches.filter((match) => {
    if (needsWeapons) {
      const matchWeapons = resolveMatchWeapons(match, snapshots, weapons);
      if (
        !matchesSlotWeaponFilter(
          matchWeapons,
          'kinetic',
          filters.kinetic,
          filters.kineticType,
        )
      ) {
        return false;
      }
      if (
        !matchesSlotWeaponFilter(
          matchWeapons,
          'energy',
          filters.energy,
          filters.energyType,
        )
      ) {
        return false;
      }
      if (
        !matchesSlotWeaponFilter(
          matchWeapons,
          'power',
          filters.power,
          filters.powerType,
        )
      ) {
        return false;
      }
    }

    if (filters.exoticArmor) {
      const exoticSnap = resolveMatchGearSnapshot(match, snapshots);
      const exoticHash = exoticSnap?.exoticArmor
        ? String(exoticSnap.exoticArmor.itemHash)
        : '';
      if (exoticHash !== filters.exoticArmor) {
        return false;
      }
    }

    return true;
  });
}

function preserveSelectedSlotOption(
  scoped: MetricsGearSlotOptions,
  all: MetricsGearSlotOptions,
  selectedWeapon: string,
  selectedWeaponType: string,
): MetricsGearSlotOptions {
  const weapons = [...scoped.weapons];
  const weaponTypes = [...scoped.weaponTypes];

  if (selectedWeapon && !scoped.weaponHashes.has(selectedWeapon)) {
    const fromAll = all.weapons.find(
      (item) => item.itemHash === selectedWeapon,
    );
    if (fromAll) {
      weapons.push({ ...fromAll, matchCount: 0, kills: 0 });
    }
  }

  if (selectedWeaponType && !scoped.weaponTypeNames.has(selectedWeaponType)) {
    const fromAll = all.weaponTypes.find(
      (item) => item.name === selectedWeaponType,
    );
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

export function getScopedMetricsGearFilterOptions(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
  filters: MetricsGearFilterSelection,
  allOptions: MetricsGearFilterOptions,
): MetricsGearFilterOptions {
  if (!hasActiveMetricsGearFilter(filters)) {
    return allOptions;
  }

  const hasKineticFilter = Boolean(filters.kinetic || filters.kineticType);
  const hasEnergyFilter = Boolean(filters.energy || filters.energyType);
  const hasPowerFilter = Boolean(filters.power || filters.powerType);
  const hasExoticFilter = Boolean(filters.exoticArmor);

  const kinetic =
    hasEnergyFilter || hasPowerFilter || hasExoticFilter
      ? preserveSelectedSlotOption(
          extractMetricsGearFilterOptions(
            filterTelemetryMatchesByGear(matches, snapshots, weapons, {
              ...filters,
              kinetic: '',
              kineticType: '',
            }),
            snapshots,
            weapons,
          ).kinetic,
          allOptions.kinetic,
          filters.kinetic,
          filters.kineticType,
        )
      : allOptions.kinetic;

  const energy =
    hasKineticFilter || hasPowerFilter || hasExoticFilter
      ? preserveSelectedSlotOption(
          extractMetricsGearFilterOptions(
            filterTelemetryMatchesByGear(matches, snapshots, weapons, {
              ...filters,
              energy: '',
              energyType: '',
            }),
            snapshots,
            weapons,
          ).energy,
          allOptions.energy,
          filters.energy,
          filters.energyType,
        )
      : allOptions.energy;

  const power =
    hasKineticFilter || hasEnergyFilter || hasExoticFilter
      ? preserveSelectedSlotOption(
          extractMetricsGearFilterOptions(
            filterTelemetryMatchesByGear(matches, snapshots, weapons, {
              ...filters,
              power: '',
              powerType: '',
            }),
            snapshots,
            weapons,
          ).power,
          allOptions.power,
          filters.power,
          filters.powerType,
        )
      : allOptions.power;

  let exoticArmor = allOptions.exoticArmor;
  if (hasKineticFilter || hasEnergyFilter || hasPowerFilter) {
    const scopedExotics = [
      ...extractMetricsGearFilterOptions(
        filterTelemetryMatchesByGear(matches, snapshots, weapons, {
          ...filters,
          exoticArmor: '',
        }),
        snapshots,
        weapons,
      ).exoticArmor,
    ];

    if (
      filters.exoticArmor &&
      !scopedExotics.some((item) => item.itemHash === filters.exoticArmor)
    ) {
      const selectedFromAll = allOptions.exoticArmor.find(
        (item) => item.itemHash === filters.exoticArmor,
      );
      if (selectedFromAll) {
        scopedExotics.push({ ...selectedFromAll, matchCount: 0 });
      }
    }
    exoticArmor = scopedExotics;
  }

  return {
    kinetic,
    energy,
    power,
    exoticArmor,
    exoticArmorHashes: new Set(exoticArmor.map((item) => item.itemHash)),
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
    for (const entry of getSnapshotWeaponSlots(snap)) {
      const hash = String(entry.weapon.itemHash);
      if (hash && hash !== '0' && !map.has(hash)) {
        map.set(hash, entry.weapon);
      }
    }
  }
  return map;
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
      if (kills <= 0 || !hash || hash === '0') {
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
    .sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.name.localeCompare(b.name);
    });

  const maxWeapons = Math.max(
    1,
    options?.maxWeapons ?? MAX_TELEMETRY_KILL_SHARE_WEAPONS,
  );
  const visible = sortedEntries.slice(0, maxWeapons);

  const highlightedHashes = (options?.highlightedWeaponHashes ?? []).filter(
    Boolean,
  );
  if (highlightedHashes.length > 0 && sortedEntries.length > maxWeapons) {
    const highlightedSet = new Set(highlightedHashes);
    const missingHighlighted = sortedEntries.filter(
      (item) =>
        highlightedSet.has(item.itemHash) &&
        !visible.some((v) => v.itemHash === item.itemHash),
    );
    let replaceIndex = visible.length - 1;
    for (const item of missingHighlighted) {
      while (
        replaceIndex >= 0 &&
        highlightedSet.has(visible[replaceIndex].itemHash)
      ) {
        replaceIndex -= 1;
      }
      if (replaceIndex < 0) {
        break;
      }
      visible[replaceIndex] = item;
      replaceIndex -= 1;
    }
  }

  const visibleWeaponKills = visible.reduce((sum, item) => sum + item.kills, 0);

  return {
    totalKills,
    weapons: visible,
    otherWeaponKills: Math.max(0, totalWeaponKills - visibleWeaponKills),
    abilityKills: Math.max(0, totalKills - totalWeaponKills),
  };
}
