import type {
  ArmorSetBonus,
  CharacterSnapshot,
  SimilarSnapshotItem,
  SlotComparison,
} from '~/api';
import { getGearItemName } from '~/components/gear-item-pill';
import {
  formatArmorSetBonusPerkList,
  formatArmorSetSummaryList,
  formatComparisonPerkNames,
} from '~/components/similar-loadouts/similar-loadouts-utils';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
  effectiveInstanceId,
  getExotic,
} from '~/hooks/use-loadout';

export const MERGED_LOADOUT_REVIEW_NOTICE =
  'Review merged loadouts, restore archived sources, or change the primary in the Merged tab of the kept loadout.';

export type MergeStartingRole = 'keep' | 'remove';
export type MergeDialogStep = 'select' | 'review';

const MAX_PREVIEW_STATS = 3;
const MAX_SUBTITLE_PARTS = 3;
const STAT_DISPLAY_ORDER = [
  'Health',
  'Melee',
  'Grenade',
  'Super',
  'Class',
  'Weapons',
] as const;

export interface LoadoutStatSummary {
  stat: string;
  value: number;
}

export interface LoadoutIdentitySummaryData {
  name: string;
  subclass?: string;
  kinetic?: string;
  energy?: string;
  power?: string;
  exoticArmor?: string;
  armorSetBonuses: string[];
  topStats: LoadoutStatSummary[];
}

export interface LoadoutDifferenceRow {
  id: string;
  label: string;
  keptValue: string;
  removedValue: string;
  isNumeric?: boolean;
  deltaFromKept?: number;
}

export type MergeGearComparison = Pick<
  SimilarSnapshotItem,
  'weaponTraits' | 'armorSets' | 'subclass'
>;

export function computeGearDifferences(
  comparison: MergeGearComparison | undefined,
  startingRole: MergeStartingRole,
): LoadoutDifferenceRow[] {
  const diffs: LoadoutDifferenceRow[] = [];
  const unavailable = 'Unavailable';

  function addRow(
    id: string,
    label: string,
    target: string,
    candidate: string,
  ) {
    diffs.push({
      id,
      label,
      keptValue: startingRole === 'keep' ? target : candidate,
      removedValue: startingRole === 'keep' ? candidate : target,
    });
  }

  function addSlot(id: string, label: string, slot?: SlotComparison) {
    if (!slot?.available) {
      addRow(id, label, unavailable, unavailable);
    } else if (!slot.match) {
      addRow(
        id,
        label,
        formatComparisonPerkNames(slot.target ?? slot.removed),
        formatComparisonPerkNames(slot.candidate ?? slot.added),
      );
    }
  }

  addSlot(
    'kinetic-traits',
    'Kinetic Traits',
    comparison?.weaponTraits?.kinetic,
  );
  addSlot('energy-traits', 'Energy Traits', comparison?.weaponTraits?.energy);

  const armor = comparison?.armorSets;
  if (!armor?.available) {
    addRow('armor-sets', 'Armor Sets', unavailable, unavailable);
  } else {
    if (!armor.bonusMatch) {
      addRow(
        'armor-set-bonuses',
        'Active Set Bonuses',
        formatArmorSetBonusPerkList(
          armor.targetSets?.flatMap((set) => set.activePerks ?? []) ?? [],
        ),
        formatArmorSetBonusPerkList(
          armor.candidateSets?.flatMap((set) => set.activePerks ?? []) ?? [],
        ),
      );
    }
    if (!armor.pieceMatch) {
      addRow(
        'armor-set-pieces',
        'Armor Set Pieces',
        formatArmorSetSummaryList(armor.targetSets),
        formatArmorSetSummaryList(armor.candidateSets),
      );
    }
  }

  addSlot('subclass-super', 'Subclass Super', comparison?.subclass?.super);
  addSlot('subclass-aspects', 'Aspects', comparison?.subclass?.aspects);
  addSlot('subclass-fragments', 'Fragments', comparison?.subclass?.fragments);
  return diffs;
}

export interface ResolvedMergePair {
  keptSnapshot: CharacterSnapshot | null;
  removedSnapshot: CharacterSnapshot | null;
}

function getOptionalItemName(
  snapshot: CharacterSnapshot,
  bucket: number,
): string | undefined {
  const item = snapshot.loadout?.[bucket];
  if (!item) return undefined;
  const name = getGearItemName(item);
  return name === 'None' ? undefined : name;
}

function getClassStatMap(snapshot: CharacterSnapshot): Map<string, number> {
  const map = new Map<string, number>();
  for (const stat of Object.values(snapshot.stats ?? {})) {
    if (!stat?.name || stat.name === 'Power') continue;
    map.set(stat.name, stat.value ?? 0);
  }
  return map;
}

function getTopClassStats(snapshot: CharacterSnapshot): LoadoutStatSummary[] {
  return Array.from(getClassStatMap(snapshot).entries())
    .filter(([, value]) => value > 0)
    .map(([stat, value]) => ({ stat, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, MAX_PREVIEW_STATS);
}

function formatArmorSetBonuses(bonuses?: ArmorSetBonus[]): {
  key: string;
  label: string;
} {
  if (!bonuses || bonuses.length === 0) {
    return { key: '', label: 'None' };
  }
  const sorted = [...bonuses].sort((a, b) =>
    a.setName.localeCompare(b.setName),
  );
  return {
    key: sorted.map((b) => `${String(b.setHash)}:${b.activeCount}`).join('|'),
    label: sorted.map((b) => `${b.activeCount}pc ${b.setName}`).join(', '),
  };
}

export function getLoadoutIdentityDetails(
  snapshot: CharacterSnapshot,
): LoadoutIdentitySummaryData {
  const exoticArmorItem = getExotic(snapshot.loadout).armor;
  const exoticArmorName = exoticArmorItem
    ? getGearItemName(exoticArmorItem)
    : undefined;

  const armorSetBonuses = (snapshot.armorSetBonuses ?? []).map(
    (bonus) => `${bonus.activeCount}pc ${bonus.setName}`,
  );

  return {
    name: snapshot.name || 'Loadout',
    subclass: getOptionalItemName(snapshot, SUBCLASS_BUCKET),
    kinetic: getOptionalItemName(snapshot, KINETIC_BUCKET),
    energy: getOptionalItemName(snapshot, ENERGY_BUCKET),
    power: getOptionalItemName(snapshot, POWER_BUCKET),
    exoticArmor: exoticArmorName === 'None' ? undefined : exoticArmorName,
    armorSetBonuses,
    topStats: getTopClassStats(snapshot),
  };
}

export function computeLoadoutDifferences(
  kept: CharacterSnapshot,
  removed: CharacterSnapshot,
  includeLegacySetBonuses = true,
): LoadoutDifferenceRow[] {
  const diffs: LoadoutDifferenceRow[] = [];

  const keptExotic = getExotic(kept.loadout).armor;
  const removedExotic = getExotic(removed.loadout).armor;
  const keptExoticName = keptExotic ? getGearItemName(keptExotic) : 'None';
  const removedExoticName = removedExotic
    ? getGearItemName(removedExotic)
    : 'None';

  if (keptExoticName !== removedExoticName) {
    diffs.push({
      id: 'exotic-armor',
      label: 'Exotic Armor',
      keptValue: keptExoticName,
      removedValue: removedExoticName,
    });
  } else if (
    keptExotic &&
    removedExotic &&
    effectiveInstanceId(keptExotic) !== effectiveInstanceId(removedExotic)
  ) {
    diffs.push({
      id: 'exotic-armor',
      label: 'Exotic Armor',
      keptValue: `${keptExoticName} (Kept roll)`,
      removedValue: `${removedExoticName} (Different roll)`,
    });
  }

  const keptPower = kept.loadout?.[POWER_BUCKET];
  const removedPower = removed.loadout?.[POWER_BUCKET];
  const keptPowerName = keptPower ? getGearItemName(keptPower) : 'None';
  const removedPowerName = removedPower
    ? getGearItemName(removedPower)
    : 'None';

  if (keptPowerName !== removedPowerName) {
    diffs.push({
      id: 'power-weapon',
      label: 'Power Weapon',
      keptValue: keptPowerName,
      removedValue: removedPowerName,
    });
  } else if (
    keptPower &&
    removedPower &&
    effectiveInstanceId(keptPower) !== effectiveInstanceId(removedPower)
  ) {
    diffs.push({
      id: 'power-weapon',
      label: 'Power Weapon',
      keptValue: `${keptPowerName} (Kept roll)`,
      removedValue: `${removedPowerName} (Different roll)`,
    });
  }

  if (includeLegacySetBonuses) {
    const keptBonuses = formatArmorSetBonuses(kept.armorSetBonuses);
    const removedBonuses = formatArmorSetBonuses(removed.armorSetBonuses);
    if (keptBonuses.key !== removedBonuses.key) {
      diffs.push({
        id: 'armor-set-bonuses',
        label: 'Set Bonuses',
        keptValue: keptBonuses.label,
        removedValue: removedBonuses.label,
      });
    }
  }

  const keptStats = getClassStatMap(kept);
  const removedStats = getClassStatMap(removed);
  const statNames = new Set<string>([
    ...STAT_DISPLAY_ORDER,
    ...keptStats.keys(),
    ...removedStats.keys(),
  ]);

  for (const statName of statNames) {
    if (!keptStats.has(statName) && !removedStats.has(statName)) continue;
    const keptVal = keptStats.get(statName) ?? 0;
    const removedVal = removedStats.get(statName) ?? 0;
    if (keptVal === removedVal) continue;
    diffs.push({
      id: `stat-${statName.toLowerCase()}`,
      label: statName,
      keptValue: String(keptVal),
      removedValue: String(removedVal),
      isNumeric: true,
      deltaFromKept: removedVal - keptVal,
    });
  }

  return diffs;
}

export function formatLoadoutOptionSubtitle(
  snapshot: CharacterSnapshot,
  referenceSnapshot?: CharacterSnapshot,
): string {
  if (referenceSnapshot) {
    const diffs = computeLoadoutDifferences(referenceSnapshot, snapshot);
    if (diffs.length === 0) {
      return 'Same core gear & stats (different armor/mods)';
    }
    return diffs
      .slice(0, MAX_SUBTITLE_PARTS)
      .map((diff) => {
        if (diff.isNumeric && diff.deltaFromKept !== undefined) {
          const sign = diff.deltaFromKept > 0 ? '+' : '';
          return `${diff.label} ${diff.removedValue} (${sign}${diff.deltaFromKept})`;
        }
        return `${diff.label}: ${diff.removedValue}`;
      })
      .join(' · ');
  }

  const details = getLoadoutIdentityDetails(snapshot);
  const distinguishingParts: string[] = [];

  if (details.exoticArmor) {
    distinguishingParts.push(details.exoticArmor);
  }
  if (details.power) {
    distinguishingParts.push(details.power);
  }
  if (details.armorSetBonuses.length > 0) {
    distinguishingParts.push(details.armorSetBonuses[0]);
  }
  if (
    distinguishingParts.length < MAX_SUBTITLE_PARTS &&
    details.topStats.length > 0
  ) {
    const primaryStat = details.topStats[0];
    distinguishingParts.push(`${primaryStat.value} ${primaryStat.stat}`);
  }

  if (distinguishingParts.length > 0) {
    return distinguishingParts.slice(0, MAX_SUBTITLE_PARTS).join(' · ');
  }

  const fallbackWeapons = [details.kinetic, details.energy]
    .filter(Boolean)
    .join(' + ');
  const fallbackParts = [fallbackWeapons, details.subclass].filter(Boolean);
  return fallbackParts.join(' · ');
}

export function resolveMergePair(
  startingSnapshot: CharacterSnapshot,
  selectedSnapshot: CharacterSnapshot | null,
  startingRole: MergeStartingRole,
): ResolvedMergePair {
  if (startingRole === 'keep') {
    return {
      keptSnapshot: startingSnapshot,
      removedSnapshot: selectedSnapshot,
    };
  }
  return {
    keptSnapshot: selectedSnapshot,
    removedSnapshot: startingSnapshot,
  };
}

export function getMergeProgressText(
  fetcherState: 'idle' | 'submitting' | 'loading',
): string {
  if (fetcherState === 'loading') {
    return 'Refreshing session loadouts...';
  }
  return 'Merging loadouts and reassigning match history across all sessions...';
}

export function getMergeButtonLoadingText(
  fetcherState: 'idle' | 'submitting' | 'loading',
): string {
  if (fetcherState === 'loading') {
    return 'Refreshing...';
  }
  return 'Merging...';
}
