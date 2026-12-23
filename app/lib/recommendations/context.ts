import {
  getFrameFiltersFromScope,
  isReliableSnapshotMatch,
  isValidHash,
  matchesBaselineScope,
  matchesGearScope,
  resolveEquippedWeapons,
  resolveExoticArmor,
  resolveMatchGearSnapshot,
  resolveSubclass,
  resolveWeaponsFromKills,
} from './attribution';
import { classifyModeBucket } from './stats';
import {
  type AttributedExoticArmor,
  type CandidateSortFallbacks,
  DEFAULT_THRESHOLDS,
  type EvaluationContext,
  type GearScope,
  type IndexedMatch,
  type ModeBucket,
  type RawTelemetryInput,
  type RecommendationThresholds,
} from './types';

function appendIndex<K>(map: Map<K, number[]>, key: K, value: number): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(value);
  } else {
    map.set(key, [value]);
  }
}

function normalizeMatchWeaponKills(
  rawWeaponKills?: Readonly<Record<string, number>>,
  rawPrecisionKills?: Readonly<Record<string, number>>,
): {
  weaponKills: Record<string, number>;
  weaponPrecisionKills: Record<string, number>;
  totalWeaponKills: number;
  totalPrecisionKills: number;
  hasWeaponKillTelemetry: boolean;
  hasPrecisionKillTelemetry: boolean;
} {
  const weaponKills: Record<string, number> = {};
  const weaponPrecisionKills: Record<string, number> = {};
  let totalWeaponKills = 0;
  let totalPrecisionKills = 0;
  let hasWeaponKillTelemetry = false;
  let hasPrecisionKillTelemetry = false;

  if (rawWeaponKills) {
    for (const [hash, rawCount] of Object.entries(rawWeaponKills)) {
      if (!isValidHash(hash) || rawCount <= 0) {
        continue;
      }
      hasWeaponKillTelemetry = true;
      weaponKills[hash] = rawCount;
      totalWeaponKills += rawCount;
    }
  }

  if (rawPrecisionKills) {
    for (const [hash, rawCount] of Object.entries(rawPrecisionKills)) {
      if (!isValidHash(hash) || rawCount <= 0) {
        continue;
      }
      const maxKills = weaponKills[hash] ?? 0;
      if (maxKills <= 0) {
        continue;
      }
      const clamped = Math.min(maxKills, rawCount);
      if (clamped > 0) {
        hasPrecisionKillTelemetry = true;
        weaponPrecisionKills[hash] = clamped;
        totalPrecisionKills += clamped;
      }
    }
  }

  return {
    weaponKills,
    weaponPrecisionKills,
    totalWeaponKills,
    totalPrecisionKills,
    hasWeaponKillTelemetry,
    hasPrecisionKillTelemetry,
  };
}

function mergeExoticMeta(
  registry: Map<string, AttributedExoticArmor>,
  exotic: AttributedExoticArmor,
): void {
  const existing = registry.get(exotic.itemHash);
  if (!existing) {
    registry.set(exotic.itemHash, exotic);
    return;
  }
  if (
    (!existing.name && exotic.name) ||
    (!existing.icon && exotic.icon) ||
    (!existing.itemTypeDisplayName && exotic.itemTypeDisplayName)
  ) {
    registry.set(exotic.itemHash, {
      ...existing,
      name: existing.name || exotic.name,
      icon: existing.icon || exotic.icon,
      itemTypeDisplayName:
        existing.itemTypeDisplayName || exotic.itemTypeDisplayName,
    });
  }
}

function toPeriodMs(period: Date | string): number {
  return period instanceof Date ? period.getTime() : new Date(period).getTime();
}

export function createEvaluationContext(
  input: RawTelemetryInput,
  thresholds: RecommendationThresholds = DEFAULT_THRESHOLDS,
  sortFallbacks?: CandidateSortFallbacks,
): EvaluationContext {
  const matches: IndexedMatch[] = [];
  const exoticArmorRegistry = new Map<string, AttributedExoticArmor>();

  const byLocation = new Map<string, number[]>();
  const bySnapshotId = new Map<string, number[]>();
  const byOriginalSnapshotId = new Map<string, number[]>();
  const byWeaponHash = new Map<string, number[]>();
  const byExoticHash = new Map<string, number[]>();
  const byFrameHash = new Map<string, number[]>();
  const byTraitPerkKey = new Map<string, number[]>();
  const byRollKey = new Map<string, number[]>();
  const byModeBucket = new Map<ModeBucket, number[]>();

  let detectedWeaponTelemetry = false;

  for (let index = 0; index < input.matches.length; index += 1) {
    const raw = input.matches[index];
    const location = raw.location?.trim() ?? '';
    const modeBucket = classifyModeBucket(raw.estimatedGameMode);
    const hasReliableSnapshot = isReliableSnapshotMatch(raw);
    const effectiveSnapshot = resolveMatchGearSnapshot(raw, input.snapshots);
    const equippedWeapons = resolveEquippedWeapons(
      effectiveSnapshot,
      input.weapons,
    );
    const weapons =
      equippedWeapons ??
      resolveWeaponsFromKills(raw.weaponKills, input.weapons);
    const exoticArmor = resolveExoticArmor(effectiveSnapshot?.exoticArmor);
    const subclass = resolveSubclass(effectiveSnapshot?.subclass);
    const killData = normalizeMatchWeaponKills(
      raw.weaponKills,
      raw.weaponPrecisionKills,
    );

    if (killData.hasWeaponKillTelemetry) {
      detectedWeaponTelemetry = true;
    }

    const indexed: IndexedMatch = {
      index,
      activityId: raw.activityId,
      periodMs: toPeriodMs(raw.period),
      location,
      activity: raw.activity,
      estimatedGameMode: raw.estimatedGameMode,
      modeBucket,
      kills: raw.kills,
      deaths: raw.deaths,
      assists: raw.assists,
      won: raw.won,
      timePlayedSeconds: raw.timePlayedSeconds,
      sessionId: raw.sessionId,
      snapshotId: raw.snapshotId?.trim() || undefined,
      originalSnapshotId: raw.originalSnapshotId?.trim() || undefined,
      snapshotConfidence: raw.snapshotConfidence,
      hasReliableSnapshot,
      effectiveSnapshot,
      equippedWeapons,
      weapons,
      exoticArmor,
      subclass,
      weaponKills: killData.weaponKills,
      weaponPrecisionKills: killData.weaponPrecisionKills,
      totalWeaponKills: killData.totalWeaponKills,
      totalPrecisionKills: killData.totalPrecisionKills,
      hasWeaponKillTelemetry: killData.hasWeaponKillTelemetry,
      hasPrecisionKillTelemetry: killData.hasPrecisionKillTelemetry,
    };

    matches.push(indexed);

    if (location) {
      appendIndex(byLocation, location, index);
    }
    if (hasReliableSnapshot && indexed.snapshotId) {
      appendIndex(bySnapshotId, indexed.snapshotId, index);
    }
    if (hasReliableSnapshot && indexed.originalSnapshotId) {
      appendIndex(byOriginalSnapshotId, indexed.originalSnapshotId, index);
    }
    if (modeBucket) {
      appendIndex(byModeBucket, modeBucket, index);
    }
    if (exoticArmor) {
      mergeExoticMeta(exoticArmorRegistry, exoticArmor);
      appendIndex(byExoticHash, exoticArmor.itemHash, index);
    }

    const seenWeapons = new Set<string>();
    const seenFrames = new Set<string>();
    const seenPerks = new Set<string>();
    const seenRolls = new Set<string>();

    for (const weapon of weapons) {
      if (!seenWeapons.has(weapon.itemHash)) {
        seenWeapons.add(weapon.itemHash);
        appendIndex(byWeaponHash, weapon.itemHash, index);
      }
      for (const perkKey of weapon.traitPerkNameKeys) {
        if (!seenPerks.has(perkKey)) {
          seenPerks.add(perkKey);
          appendIndex(byTraitPerkKey, perkKey, index);
        }
      }
      if (weapon.rollKey && !seenRolls.has(weapon.rollKey)) {
        seenRolls.add(weapon.rollKey);
        appendIndex(byRollKey, weapon.rollKey, index);
      }
    }

    for (const weapon of equippedWeapons ?? []) {
      if (
        weapon.intrinsicFrame &&
        !seenFrames.has(weapon.intrinsicFrame.hash)
      ) {
        seenFrames.add(weapon.intrinsicFrame.hash);
        appendIndex(byFrameHash, weapon.intrinsicFrame.hash, index);
      }
    }
  }

  return {
    matches,
    snapshots: input.snapshots,
    weapons: input.weapons,
    exoticArmor: exoticArmorRegistry,
    indexes: {
      byLocation,
      bySnapshotId,
      byOriginalSnapshotId,
      byWeaponHash,
      byExoticHash,
      byFrameHash,
      byTraitPerkKey,
      byRollKey,
      byModeBucket,
    },
    thresholds,
    hasWeaponTelemetry: input.hasWeaponTelemetry ?? detectedWeaponTelemetry,
    sortFallbacks,
  };
}

function mergeSortedUniqueIndices(
  a: readonly number[],
  b: readonly number[],
): number[] {
  const merged: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      merged.push(a[i]);
      i += 1;
      j += 1;
    } else if (a[i] < b[j]) {
      merged.push(a[i]);
      i += 1;
    } else {
      merged.push(b[j]);
      j += 1;
    }
  }
  while (i < a.length) {
    merged.push(a[i]);
    i += 1;
  }
  while (j < b.length) {
    merged.push(b[j]);
    j += 1;
  }
  return merged;
}

function pickSmallestCandidateList(
  candidates: readonly (readonly number[])[],
): readonly number[] | undefined {
  let smallest: readonly number[] | undefined;
  for (const list of candidates) {
    if (!smallest || list.length < smallest.length) {
      smallest = list;
    }
  }
  return smallest;
}

function collectBaselineCandidates(
  ctx: EvaluationContext,
  scope: GearScope,
): readonly number[] | undefined {
  const lists: (readonly number[])[] = [];
  const location = scope.location?.trim();
  if (location) {
    lists.push(ctx.indexes.byLocation.get(location) ?? []);
  }
  if (scope.modeBucket) {
    lists.push(ctx.indexes.byModeBucket.get(scope.modeBucket) ?? []);
  }
  if (scope.gameMode && scope.gameMode !== 'allGameModes') {
    const modeBucket = classifyModeBucket(scope.gameMode);
    if (modeBucket) {
      lists.push(ctx.indexes.byModeBucket.get(modeBucket) ?? []);
    }
  }
  return pickSmallestCandidateList(lists);
}

function collectScopedCandidates(
  ctx: EvaluationContext,
  scope: GearScope,
): readonly number[] | undefined {
  const lists: (readonly number[])[] = [];

  const baseline = collectBaselineCandidates(ctx, scope);
  if (baseline) {
    lists.push(baseline);
  }

  const snapshotId = scope.snapshotId?.trim();
  if (snapshotId) {
    const primary = ctx.indexes.bySnapshotId.get(snapshotId) ?? [];
    const original = ctx.indexes.byOriginalSnapshotId.get(snapshotId) ?? [];
    if (primary.length === 0) {
      lists.push(original);
    } else if (original.length === 0) {
      lists.push(primary);
    } else {
      lists.push(mergeSortedUniqueIndices(primary, original));
    }
  }

  const exotic = scope.exoticArmor?.trim();
  if (exotic) {
    lists.push(ctx.indexes.byExoticHash.get(exotic) ?? []);
  }

  for (const hash of [scope.kinetic, scope.energy, scope.power]) {
    const trimmed = hash?.trim();
    if (trimmed) {
      lists.push(ctx.indexes.byWeaponHash.get(trimmed) ?? []);
    }
  }

  const roll = scope.weaponRoll?.trim();
  if (roll) {
    lists.push(ctx.indexes.byRollKey.get(roll) ?? []);
  }

  const perk = scope.traitPerk?.trim().toLowerCase();
  if (perk) {
    lists.push(ctx.indexes.byTraitPerkKey.get(perk) ?? []);
  }

  for (const { hash } of getFrameFiltersFromScope(scope)) {
    lists.push(ctx.indexes.byFrameHash.get(hash) ?? []);
  }

  return pickSmallestCandidateList(lists);
}

export function selectBaselineMatches(
  ctx: EvaluationContext,
  scope: GearScope,
): IndexedMatch[] {
  const candidates = collectBaselineCandidates(ctx, scope);
  const selected: IndexedMatch[] = [];

  if (candidates) {
    for (const idx of candidates) {
      const match = ctx.matches[idx];
      if (matchesBaselineScope(match, scope)) {
        selected.push(match);
      }
    }
    return selected;
  }

  for (const match of ctx.matches) {
    if (matchesBaselineScope(match, scope)) {
      selected.push(match);
    }
  }
  return selected;
}

export function selectScopedMatches(
  ctx: EvaluationContext,
  scope: GearScope,
): IndexedMatch[] {
  const candidates = collectScopedCandidates(ctx, scope);
  const selected: IndexedMatch[] = [];

  if (candidates) {
    for (const idx of candidates) {
      const match = ctx.matches[idx];
      if (
        matchesBaselineScope(match, scope) &&
        matchesGearScope(match, scope)
      ) {
        selected.push(match);
      }
    }
    return selected;
  }

  for (const match of ctx.matches) {
    if (matchesBaselineScope(match, scope) && matchesGearScope(match, scope)) {
      selected.push(match);
    }
  }
  return selected;
}
