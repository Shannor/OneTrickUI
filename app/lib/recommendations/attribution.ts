import type {
  TelemetryExoticArmorSummary,
  TelemetryIntrinsicFrame,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetrySubclassSummary,
  TelemetryTraitPerk,
  TelemetryWeaponSummary,
} from '~/api';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import {
  type AttributedExoticArmor,
  type AttributedIntrinsicFrame,
  type AttributedSubclass,
  type AttributedWeapon,
  type GearScope,
  type IndexedMatch,
  type NormalizedTraitPerk,
  RECOMMENDATION_WEAPON_SLOTS,
  type RecommendationWeaponSlot,
  type SlotFrameScope,
} from './types';

const ROLL_KEY_PERK_PREFIX = 'perks:';

const BUCKET_HASH_TO_SLOT: ReadonlyMap<number, RecommendationWeaponSlot> =
  new Map([
    [KineticBucket, 'kinetic'],
    [EnergyBucket, 'energy'],
    [PowerBucket, 'power'],
  ]);

export function isValidHash(hash: string): boolean {
  const trimmed = hash.trim();
  return Boolean(trimmed && trimmed !== '0');
}

function parsePositiveFrameHash(value?: string): string {
  const hash = value?.trim() ?? '';
  return /^[1-9]\d*$/.test(hash) ? hash : '';
}

export function isReliableSnapshotMatch(
  match: Pick<TelemetryMatch, 'snapshotConfidence'>,
): boolean {
  return (
    match.snapshotConfidence !== 'noMatch' &&
    match.snapshotConfidence !== 'notFound'
  );
}

export function resolveEffectiveSnapshotId(
  match: Pick<
    TelemetryMatch,
    'snapshotId' | 'originalSnapshotId' | 'snapshotConfidence'
  >,
  snapshots: Readonly<Record<string, TelemetrySnapshotSummary>>,
): string | undefined {
  if (!isReliableSnapshotMatch(match)) {
    return undefined;
  }
  if (match.snapshotId && snapshots[match.snapshotId]) {
    return match.snapshotId;
  }
  if (match.originalSnapshotId && snapshots[match.originalSnapshotId]) {
    return match.originalSnapshotId;
  }
  return undefined;
}

export function resolveMatchGearSnapshot(
  match: Pick<
    TelemetryMatch,
    'snapshotId' | 'originalSnapshotId' | 'snapshotConfidence'
  >,
  snapshots: Readonly<Record<string, TelemetrySnapshotSummary>>,
): TelemetrySnapshotSummary | undefined {
  if (!isReliableSnapshotMatch(match)) {
    return undefined;
  }

  const primary = match.snapshotId ? snapshots[match.snapshotId] : undefined;
  const original = match.originalSnapshotId
    ? snapshots[match.originalSnapshotId]
    : undefined;

  if (!original) return primary;
  if (!primary) return original;

  // Merge per-slot so pre-merge records preserve exact weapons/perks, Power,
  // Exotic armor, and Subclass while falling back to snapshotId for omitted slots.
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

export function resolveBucketWeaponSlot(
  bucketHash?: bigint | number,
): RecommendationWeaponSlot | undefined {
  if (bucketHash == null) {
    return undefined;
  }
  return BUCKET_HASH_TO_SLOT.get(Number(bucketHash));
}

export const UNNAMED_TRAIT_PERK_KEY = '__unnamed__';

export function normalizeTraitPerkNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function getTraitPerkFilterKey(name: string): string {
  return normalizeTraitPerkNameKey(name) || UNNAMED_TRAIT_PERK_KEY;
}

export function normalizeWeaponTraitPerks(
  perks?: readonly TelemetryTraitPerk[],
): NormalizedTraitPerk[] {
  if (!perks || perks.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: NormalizedTraitPerk[] = [];
  for (const perk of perks) {
    const hash = String(perk.hash);
    if (!isValidHash(hash) || seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    normalized.push({
      hash,
      name: perk.name?.trim() || '',
      icon: perk.icon?.trim() || undefined,
    });
  }
  return normalized;
}

export function buildTraitPerkSignature(
  traitPerks: readonly NormalizedTraitPerk[],
): string {
  return [...new Set(traitPerks.map((perk) => perk.hash))].sort().join(',');
}

export function buildTraitPerkNameSignature(
  traitPerks: readonly NormalizedTraitPerk[],
): string {
  return [
    ...new Set(
      traitPerks
        .map((perk) => normalizeTraitPerkNameKey(perk.name))
        .filter(Boolean),
    ),
  ]
    .sort()
    .join(',');
}

export function buildWeaponRollKey(
  weaponHash: string,
  instanceId: string | undefined,
  traitPerks: readonly NormalizedTraitPerk[],
): string | undefined {
  const trimmedHash = weaponHash.trim();
  if (!isValidHash(trimmedHash) || traitPerks.length === 0) {
    return undefined;
  }
  const signature = buildTraitPerkSignature(traitPerks);
  if (!signature) {
    return undefined;
  }
  const trimmedInstance = instanceId?.trim();
  if (trimmedInstance) {
    return `${trimmedHash}:${trimmedInstance}:${signature}`;
  }
  return `${trimmedHash}:${ROLL_KEY_PERK_PREFIX}${signature}`;
}

export function normalizeIntrinsicFrame(
  frame?: TelemetryIntrinsicFrame,
): AttributedIntrinsicFrame | undefined {
  const name = frame?.name?.trim();
  if (!frame || !name || frame.hash <= 0n) {
    return undefined;
  }
  return {
    hash: String(frame.hash),
    name,
    icon: frame.icon?.trim() || undefined,
  };
}

function resolveVerifiedFrame(
  tierType: number,
  primary?: TelemetryWeaponSummary,
  secondary?: TelemetryWeaponSummary,
): AttributedIntrinsicFrame | undefined {
  if (tierType <= 0 || tierType >= EXOTIC_TIER_TYPE) {
    return undefined;
  }
  return (
    normalizeIntrinsicFrame(primary?.weaponFrame) ??
    normalizeIntrinsicFrame(secondary?.weaponFrame) ??
    normalizeIntrinsicFrame(primary?.intrinsicFrame) ??
    normalizeIntrinsicFrame(secondary?.intrinsicFrame)
  );
}

export function resolveAttributedWeapon(
  hash: string,
  primary?: TelemetryWeaponSummary,
  secondary?: TelemetryWeaponSummary,
  slotHint?: RecommendationWeaponSlot,
): AttributedWeapon {
  const traitPerks = normalizeWeaponTraitPerks(
    primary?.traitPerks ?? secondary?.traitPerks,
  );
  const traitPerkNameKeys = [
    ...new Set(traitPerks.map((perk) => getTraitPerkFilterKey(perk.name))),
  ];
  const instanceId =
    primary?.instanceId?.trim() || secondary?.instanceId?.trim() || undefined;
  const tierType = primary?.tierType || secondary?.tierType || 0;

  return {
    itemHash: hash,
    name: primary?.name?.trim() || secondary?.name?.trim() || '',
    icon: primary?.icon?.trim() || secondary?.icon?.trim() || undefined,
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
    traitPerkNameKeys,
    rollKey: buildWeaponRollKey(hash, instanceId, traitPerks),
    intrinsicFrame: resolveVerifiedFrame(tierType, primary, secondary),
  };
}

export function resolveExoticArmor(
  exotic?: TelemetryExoticArmorSummary,
): AttributedExoticArmor | undefined {
  if (!exotic) {
    return undefined;
  }
  const hash = String(exotic.itemHash);
  if (!isValidHash(hash)) {
    return undefined;
  }
  const perkHashes = exotic.perkHashes
    ? [
        ...new Set(
          exotic.perkHashes
            .map((perk) => String(perk))
            .filter((perk) => isValidHash(perk)),
        ),
      ].sort()
    : [];

  return {
    itemHash: hash,
    name: exotic.name?.trim() || '',
    icon: exotic.icon?.trim() || undefined,
    itemTypeDisplayName: exotic.itemTypeDisplayName?.trim() || undefined,
    tierType: exotic.tierType || EXOTIC_TIER_TYPE,
    perkHashes,
  };
}

export function resolveSubclass(
  subclass?: TelemetrySubclassSummary,
): AttributedSubclass | undefined {
  if (!subclass) {
    return undefined;
  }
  const hash = String(subclass.itemHash);
  if (!isValidHash(hash)) {
    return undefined;
  }
  return {
    itemHash: hash,
    name: subclass.name?.trim() || '',
    icon: subclass.icon?.trim() || undefined,
  };
}

export function resolveEquippedWeapons(
  snapshot: TelemetrySnapshotSummary | undefined,
  weapons: Readonly<Record<string, TelemetryWeaponSummary>>,
): AttributedWeapon[] | undefined {
  if (!snapshot) {
    return undefined;
  }

  const seen = new Set<string>();
  const resolved: AttributedWeapon[] = [];
  for (const slot of RECOMMENDATION_WEAPON_SLOTS) {
    const weapon = snapshot[slot];
    if (!weapon) {
      continue;
    }
    const hash = String(weapon.itemHash);
    if (!isValidHash(hash) || seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    resolved.push(resolveAttributedWeapon(hash, weapon, weapons[hash], slot));
  }

  return resolved.length > 0 ? resolved : undefined;
}

export function resolveWeaponsFromKills(
  weaponKills: Readonly<Record<string, number>> | undefined,
  weapons: Readonly<Record<string, TelemetryWeaponSummary>>,
): AttributedWeapon[] {
  if (!weaponKills) {
    return [];
  }
  const resolved: AttributedWeapon[] = [];
  for (const [hash, kills] of Object.entries(weaponKills)) {
    if (kills <= 0 || !isValidHash(hash)) {
      continue;
    }
    const meta = weapons[hash];
    if (meta) {
      resolved.push(resolveAttributedWeapon(hash, meta));
    }
  }
  return resolved;
}

export function resolveMatchWeapons(
  match: TelemetryMatch,
  snapshots: Readonly<Record<string, TelemetrySnapshotSummary>>,
  weapons: Readonly<Record<string, TelemetryWeaponSummary>>,
): AttributedWeapon[] {
  const snapshot = resolveMatchGearSnapshot(match, snapshots);
  return (
    resolveEquippedWeapons(snapshot, weapons) ??
    resolveWeaponsFromKills(match.weaponKills, weapons)
  );
}

function getScopeSlotFilter(
  scope: GearScope,
  slot: RecommendationWeaponSlot,
): { weapon: string; weaponType: string } {
  if (slot === 'kinetic') {
    return {
      weapon: scope.kinetic?.trim() ?? '',
      weaponType: scope.kineticType?.trim() ?? '',
    };
  }
  if (slot === 'energy') {
    return {
      weapon: scope.energy?.trim() ?? '',
      weaponType: scope.energyType?.trim() ?? '',
    };
  }
  return {
    weapon: scope.power?.trim() ?? '',
    weaponType: scope.powerType?.trim() ?? '',
  };
}

function getScopeSlotFrameHash(
  scope: GearScope,
  slot: RecommendationWeaponSlot,
): string | undefined {
  if (slot === 'kinetic') {
    return scope.kineticFrame;
  }
  if (slot === 'energy') {
    return scope.energyFrame;
  }
  return scope.powerFrame;
}

export function getFrameFiltersFromScope(scope: GearScope): SlotFrameScope[] {
  const frames: SlotFrameScope[] = [];
  for (const slot of RECOMMENDATION_WEAPON_SLOTS) {
    const hash = parsePositiveFrameHash(getScopeSlotFrameHash(scope, slot));
    if (hash) {
      frames.push({ slot, hash });
    }
  }
  const legacyHash = parsePositiveFrameHash(scope.intrinsicFrame);
  if (frames.length === 0 && legacyHash) {
    frames.push({ hash: legacyHash });
  }
  return frames;
}

export function hasAnyWeaponScope(scope: GearScope): boolean {
  return RECOMMENDATION_WEAPON_SLOTS.some((slot) => {
    const { weapon, weaponType } = getScopeSlotFilter(scope, slot);
    return Boolean(weapon || weaponType);
  });
}

export function hasActiveGearFacet(scope: GearScope): boolean {
  return Boolean(
    scope.snapshotId?.trim() ||
    hasAnyWeaponScope(scope) ||
    getFrameFiltersFromScope(scope).length > 0 ||
    scope.exoticArmor?.trim() ||
    scope.traitPerk?.trim() ||
    scope.weaponRoll?.trim(),
  );
}

export function getWeaponsInFrameScope(
  equipped: readonly AttributedWeapon[],
  scope: GearScope,
  slot?: RecommendationWeaponSlot,
): readonly AttributedWeapon[] {
  if (slot) {
    return equipped.filter((item) => item.slot === slot);
  }
  const hasTypeFilter = RECOMMENDATION_WEAPON_SLOTS.some((itemSlot) =>
    Boolean(getScopeSlotFilter(scope, itemSlot).weaponType),
  );
  if (!hasTypeFilter) {
    return equipped;
  }
  return equipped.filter((item) => {
    const type = item.slot && getScopeSlotFilter(scope, item.slot).weaponType;
    return Boolean(type && type === item.itemTypeDisplayName);
  });
}

export function getScopedMatchKillTotals(
  match: IndexedMatch,
  scope: GearScope,
): { weaponKills: number; precisionKills: number } {
  const frameFilters = getFrameFiltersFromScope(scope);
  const hasWeaponFilter = hasAnyWeaponScope(scope);
  const weaponRoll = scope.weaponRoll?.trim() ?? '';
  const traitPerkKey = scope.traitPerk
    ? normalizeTraitPerkNameKey(scope.traitPerk)
    : '';
  const hasPerkOrRollFilter = Boolean(weaponRoll || traitPerkKey);

  if (!hasWeaponFilter && frameFilters.length === 0 && !hasPerkOrRollFilter) {
    return {
      weaponKills: match.totalWeaponKills,
      precisionKills: match.totalPrecisionKills,
    };
  }

  const matchesPerkOrRoll = (item: AttributedWeapon): boolean => {
    if (weaponRoll && item.rollKey !== weaponRoll) {
      return false;
    }
    if (traitPerkKey && !item.traitPerkNameKeys.includes(traitPerkKey)) {
      return false;
    }
    return true;
  };

  const frameMatches = new Set<string>();
  const equipped = match.equippedWeapons ?? [];
  for (const { slot, hash } of frameFilters) {
    for (const item of getWeaponsInFrameScope(equipped, scope, slot)) {
      if (item.intrinsicFrame?.hash === hash) {
        frameMatches.add(item.itemHash);
      }
    }
  }

  const matchedHashes = new Set<string>();

  if (hasWeaponFilter) {
    for (const slot of RECOMMENDATION_WEAPON_SLOTS) {
      const filter = getScopeSlotFilter(scope, slot);
      if (!filter.weapon && !filter.weaponType) {
        continue;
      }
      const slotHasFrameFilter = frameFilters.some(
        (frame) => frame.slot === slot,
      );
      for (const item of match.weapons) {
        if (item.slot !== slot) {
          continue;
        }
        const slotMatches = filter.weapon
          ? item.itemHash === filter.weapon
          : item.itemTypeDisplayName === filter.weaponType;
        if (!slotMatches || !matchesPerkOrRoll(item)) {
          continue;
        }
        if (slotHasFrameFilter && !frameMatches.has(item.itemHash)) {
          continue;
        }
        matchedHashes.add(item.itemHash);
      }
    }
    for (const { slot, hash } of frameFilters) {
      if (slot) {
        const filter = getScopeSlotFilter(scope, slot);
        if (filter.weapon || filter.weaponType) {
          continue;
        }
      }
      for (const item of getWeaponsInFrameScope(equipped, scope, slot)) {
        if (item.intrinsicFrame?.hash === hash) {
          matchedHashes.add(item.itemHash);
        }
      }
    }
  } else if (hasPerkOrRollFilter) {
    for (const item of match.weapons) {
      if (!matchesPerkOrRoll(item)) {
        continue;
      }
      if (frameFilters.length > 0 && !frameMatches.has(item.itemHash)) {
        continue;
      }
      matchedHashes.add(item.itemHash);
    }
  } else {
    for (const hash of frameMatches) {
      matchedHashes.add(hash);
    }
  }

  let weaponKills = 0;
  let precisionKills = 0;
  for (const hash of matchedHashes) {
    weaponKills += match.weaponKills[hash] ?? 0;
    precisionKills += match.weaponPrecisionKills[hash] ?? 0;
  }
  return { weaponKills, precisionKills };
}

export function getWeaponsInPerkScope(
  weapons: readonly AttributedWeapon[],
  scope: GearScope,
): AttributedWeapon[] {
  if (!hasAnyWeaponScope(scope)) {
    return [...weapons];
  }
  return weapons.filter((item) => {
    if (!item.slot) {
      return false;
    }
    const { weapon, weaponType } = getScopeSlotFilter(scope, item.slot);
    if (!weapon && !weaponType) {
      return false;
    }
    return weapon
      ? item.itemHash === weapon
      : item.itemTypeDisplayName === weaponType;
  });
}

function matchesSlotWeaponScope(
  weapons: readonly AttributedWeapon[],
  slot: RecommendationWeaponSlot,
  filter: { weapon: string; weaponType: string },
): boolean {
  if (!filter.weapon && !filter.weaponType) {
    return true;
  }
  return weapons.some((item) => {
    if (item.slot !== slot) {
      return false;
    }
    return filter.weapon
      ? item.itemHash === filter.weapon
      : item.itemTypeDisplayName === filter.weaponType;
  });
}

export function matchesBaselineScope(
  match: IndexedMatch,
  scope: GearScope,
): boolean {
  if (scope.location?.trim() && match.location !== scope.location.trim()) {
    return false;
  }
  if (scope.gameMode && scope.gameMode !== 'allGameModes') {
    if (match.estimatedGameMode !== scope.gameMode) {
      return false;
    }
  }
  if (scope.modeBucket && match.modeBucket !== scope.modeBucket) {
    return false;
  }
  if (scope.timeWindow) {
    if (
      Number.isNaN(match.periodMs) ||
      match.periodMs < scope.timeWindow.startMs ||
      match.periodMs > scope.timeWindow.endMs
    ) {
      return false;
    }
  }
  return true;
}

export function matchesGearScope(
  match: IndexedMatch,
  scope: GearScope,
): boolean {
  const snapshotId = scope.snapshotId?.trim();
  if (snapshotId) {
    if (
      !match.hasReliableSnapshot ||
      (match.snapshotId !== snapshotId &&
        match.originalSnapshotId !== snapshotId)
    ) {
      return false;
    }
  }

  const frameFilters = getFrameFiltersFromScope(scope);
  if (frameFilters.length > 0) {
    const equipped = match.equippedWeapons ?? [];
    const matchesFrames = frameFilters.every(({ slot, hash }) =>
      getWeaponsInFrameScope(equipped, scope, slot).some(
        (item) => item.intrinsicFrame?.hash === hash,
      ),
    );
    if (!matchesFrames) {
      return false;
    }
  }

  if (hasAnyWeaponScope(scope)) {
    const matchesSlots = RECOMMENDATION_WEAPON_SLOTS.every((slot) =>
      matchesSlotWeaponScope(
        match.weapons,
        slot,
        getScopeSlotFilter(scope, slot),
      ),
    );
    if (!matchesSlots) {
      return false;
    }
  }

  const weaponRoll = scope.weaponRoll?.trim();
  const traitPerkKey = scope.traitPerk
    ? normalizeTraitPerkNameKey(scope.traitPerk)
    : '';
  if (weaponRoll || traitPerkKey) {
    const scopedWeapons = getWeaponsInPerkScope(match.weapons, scope);
    if (
      weaponRoll &&
      !scopedWeapons.some((item) => item.rollKey === weaponRoll)
    ) {
      return false;
    }
    if (
      traitPerkKey &&
      !scopedWeapons.some((item) =>
        item.traitPerkNameKeys.includes(traitPerkKey),
      )
    ) {
      return false;
    }
  }

  const exoticArmor = scope.exoticArmor?.trim();
  if (exoticArmor && match.exoticArmor?.itemHash !== exoticArmor) {
    return false;
  }

  return true;
}
