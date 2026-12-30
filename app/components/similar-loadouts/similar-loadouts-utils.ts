import type {
  ArmorSetBonus,
  ArmorSetBonusPerk,
  ArmorSetBonusSummary,
  CharacterSnapshot,
  ComparisonPerk,
  ItemSnapshot,
  SimilarSnapshotItem,
  SlotComparison,
} from '~/api';
import { getGearItemName } from '~/components/gear-item-pill';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
  effectiveInstanceId,
  getExotic,
} from '~/hooks/use-loadout';

export interface PrimaryTargetComparison {
  target: CharacterSnapshot;
  exoticArmor?: ItemSnapshot;
  powerWeapon?: ItemSnapshot;
  subclass?: ItemSnapshot;
  kineticWeapon?: ItemSnapshot;
  energyWeapon?: ItemSnapshot;
  classStatMap: Record<string, number>;
  armorSetBonuses?: ArmorSetBonus[];
}

export function buildPrimaryTargetComparison(
  target: CharacterSnapshot,
): PrimaryTargetComparison {
  return {
    target,
    exoticArmor: getExotic(target.loadout).armor,
    powerWeapon: target.loadout?.[POWER_BUCKET],
    subclass: target.loadout?.[SUBCLASS_BUCKET],
    kineticWeapon: target.loadout?.[KINETIC_BUCKET],
    energyWeapon: target.loadout?.[ENERGY_BUCKET],
    classStatMap: extractClassStatMap(target),
    armorSetBonuses: target.armorSetBonuses,
  };
}

export function extractClassStatMap(
  snapshot?: CharacterSnapshot,
): Record<string, number> {
  const map: Record<string, number> = {};
  if (!snapshot?.stats) return map;
  for (const stat of Object.values(snapshot.stats)) {
    if (stat?.name && stat.name !== 'Power') {
      map[stat.name] = stat.value ?? 0;
    }
  }
  return map;
}

export function isEligibleForSelectAllHigh(
  item: SimilarSnapshotItem,
  similarityV2Enabled: boolean,
): boolean {
  if (item.tier !== 'high') return false;
  if (!similarityV2Enabled) return true;

  if (!item.exoticArmorMatch) return false;
  if (!item.weaponTraits || !item.armorSets || !item.subclass) {
    return false;
  }
  if (
    !item.weaponTraits.kinetic.available ||
    !item.weaponTraits.kinetic.match ||
    !item.weaponTraits.energy.available ||
    !item.weaponTraits.energy.match
  ) {
    return false;
  }
  if (!item.armorSets.available || !item.armorSets.bonusMatch) {
    return false;
  }
  if (
    !item.subclass.super.available ||
    !item.subclass.super.match ||
    !item.subclass.aspects.available ||
    !item.subclass.aspects.match ||
    !item.subclass.fragments.available ||
    !item.subclass.fragments.match
  ) {
    return false;
  }

  return true;
}

export const ARMOR_MOD_SLOTS = [
  { key: 'helmet', label: 'Helmet', category: 'Helmet Mods' },
  { key: 'gauntlets', label: 'Gauntlets', category: 'Gauntlets Mods' },
  { key: 'chest', label: 'Chest', category: 'Chest Mods' },
  { key: 'legs', label: 'Legs', category: 'Legs Mods' },
  { key: 'classItem', label: 'Class Item', category: 'Class Item Mods' },
] as const;

export function formatComparisonPerkNames(perks?: ComparisonPerk[]): string {
  if (!perks || perks.length === 0) return 'None';
  const ordered: { name: string; count: number }[] = [];
  const indexByKey = new Map<string, number>();
  for (const perk of perks) {
    const key = String(perk.hash);
    const existingIndex = indexByKey.get(key);
    if (existingIndex !== undefined) {
      ordered[existingIndex].count += 1;
      continue;
    }
    indexByKey.set(key, ordered.length);
    ordered.push({ name: perk.name || `Plug ${perk.hash}`, count: 1 });
  }
  return ordered
    .map(({ name, count }) => (count > 1 ? `${count}x ${name}` : name))
    .join(', ');
}

export function formatArmorSetSummaryList(
  sets?: ArmorSetBonusSummary[],
): string {
  if (!sets || sets.length === 0) return 'None';
  return sets.map((set) => `${set.setName} (${set.pieceCount}pc)`).join(' + ');
}

export function toActiveArmorSetBonuses(
  sets?: ArmorSetBonusSummary[],
): ArmorSetBonus[] {
  if (!sets || sets.length === 0) return [];
  return sets
    .filter((set) => (set.activePerks?.length ?? 0) > 0)
    .map((set) => ({
      setHash: set.setHash,
      setName: set.setName,
      activeCount: set.pieceCount,
      activePerks: set.activePerks ?? [],
    }));
}

function getActivePerkMap(
  sets?: ArmorSetBonusSummary[],
): Map<string, ArmorSetBonusPerk> {
  const map = new Map<string, ArmorSetBonusPerk>();
  if (!sets) return map;
  for (const set of sets) {
    for (const perk of set.activePerks ?? []) {
      map.set(`${String(perk.hash)}-${perk.requiredSetCount}`, perk);
    }
  }
  return map;
}

export function formatArmorSetBonusPerkList(
  perks: ArmorSetBonusPerk[],
): string {
  if (perks.length === 0) return 'None';
  return perks
    .map((perk) => `${perk.name} (${perk.requiredSetCount}pc)`)
    .join(', ');
}

export type ComparisonNoteKind = 'diff' | 'unavailable';

export interface ComparisonNote {
  kind: ComparisonNoteKind;
  category: string;
  label: string;
  detail?: string;
}

function addSlotComparisonNote(
  notes: ComparisonNote[],
  category: string,
  slot: SlotComparison,
) {
  if (!slot.available) {
    notes.push({
      kind: 'unavailable',
      category,
      label: `${category} Unavailable`,
      detail: 'Legacy snapshot is missing metadata for this slot.',
    });
    return;
  }

  if (!slot.match) {
    const hasDelta =
      (slot.removed?.length ?? 0) > 0 || (slot.added?.length ?? 0) > 0;
    const primaryNames = formatComparisonPerkNames(
      hasDelta ? slot.removed : slot.target,
    );
    const candidateNames = formatComparisonPerkNames(
      hasDelta ? slot.added : slot.candidate,
    );
    notes.push({
      kind: 'diff',
      category,
      label: `${category} Differ`,
      detail: `${primaryNames} -> ${candidateNames}`,
    });
  }
}

export function getCandidateComparisonNotes(
  item: Omit<SimilarSnapshotItem, 'tier'>,
  targetComparison?: PrimaryTargetComparison,
  similarityV2Enabled = false,
): ComparisonNote[] {
  const notes: ComparisonNote[] = [];

  if (!item.exoticArmorMatch) {
    const targetExotic = targetComparison?.exoticArmor;
    const candidateExotic = getExotic(item.snapshot.loadout).armor;
    let detail: string | undefined;
    if (targetExotic || candidateExotic) {
      const targetName = targetExotic
        ? getGearItemName(targetExotic)
        : 'No Exotic Armor';
      const candidateName = candidateExotic
        ? getGearItemName(candidateExotic)
        : 'No Exotic Armor';
      const sameNameDiffRoll =
        Boolean(targetExotic) &&
        Boolean(candidateExotic) &&
        targetName === candidateName &&
        effectiveInstanceId(targetExotic) !==
          effectiveInstanceId(candidateExotic);
      detail = sameNameDiffRoll
        ? `${targetName} (Different Roll)`
        : `${targetName} -> ${candidateName}`;
    }
    notes.push({
      kind: 'diff',
      category: 'Exotic Armor',
      label: 'Different Exotic Armor',
      detail,
    });
  }

  if (item.weaponTraits) {
    addSlotComparisonNote(notes, 'Kinetic Traits', item.weaponTraits.kinetic);
    addSlotComparisonNote(notes, 'Energy Traits', item.weaponTraits.energy);
  } else if (similarityV2Enabled) {
    notes.push({
      kind: 'unavailable',
      category: 'Weapon Traits',
      label: 'Weapon Trait Data Unavailable',
      detail: 'Weapon trait comparison metadata was not provided.',
    });
  }

  if (item.armorSets) {
    if (!item.armorSets.available) {
      notes.push({
        kind: 'unavailable',
        category: 'Armor Sets',
        label: 'Armor Set Data Unavailable',
        detail:
          'At least one snapshot is missing equipped armor slot or set bonus metadata.',
      });
    } else {
      if (!item.armorSets.bonusMatch) {
        const targetPerks = getActivePerkMap(item.armorSets.targetSets);
        const candidatePerks = getActivePerkMap(item.armorSets.candidateSets);
        const lost = [...targetPerks.entries()]
          .filter(([key]) => !candidatePerks.has(key))
          .map(([, perk]) => perk);
        const gained = [...candidatePerks.entries()]
          .filter(([key]) => !targetPerks.has(key))
          .map(([, perk]) => perk);
        notes.push({
          kind: 'diff',
          category: 'Armor Set Bonuses',
          label: 'Armor Set Bonuses Differ',
          detail: `${formatArmorSetBonusPerkList(lost)} -> ${formatArmorSetBonusPerkList(gained)}`,
        });
      }
      if (!item.armorSets.pieceMatch) {
        notes.push({
          kind: 'diff',
          category: 'Armor Set Pieces',
          label: 'Armor Set Piece Counts Differ',
          detail: `${formatArmorSetSummaryList(item.armorSets.targetSets)} -> ${formatArmorSetSummaryList(item.armorSets.candidateSets)}`,
        });
      }
    }
  } else if (similarityV2Enabled) {
    notes.push({
      kind: 'unavailable',
      category: 'Armor Sets',
      label: 'Armor Set Data Unavailable',
      detail: 'Armor set comparison metadata was not provided.',
    });
  } else if (!item.armorSetBonusMatch) {
    notes.push({
      kind: 'diff',
      category: 'Armor Set Bonuses',
      label: 'Armor Set Bonuses Differ',
    });
  }

  if (item.subclass) {
    addSlotComparisonNote(notes, 'Super', item.subclass.super);
    addSlotComparisonNote(notes, 'Aspects', item.subclass.aspects);
    addSlotComparisonNote(notes, 'Fragments', item.subclass.fragments);
  } else if (similarityV2Enabled) {
    notes.push({
      kind: 'unavailable',
      category: 'Subclass',
      label: 'Subclass Data Unavailable',
      detail: 'Subclass comparison metadata was not provided.',
    });
  }

  if (item.armorMods) {
    for (const slot of ARMOR_MOD_SLOTS) {
      addSlotComparisonNote(notes, slot.category, item.armorMods[slot.key]);
    }
  } else if (similarityV2Enabled) {
    notes.push({
      kind: 'unavailable',
      category: 'Armor Mods',
      label: 'Armor Mod Data Unavailable',
      detail: 'Armor mod comparison metadata was not provided.',
    });
  }

  if (!item.powerWeaponMatch) {
    const targetPower = targetComparison?.powerWeapon;
    const candidatePower = item.snapshot.loadout?.[POWER_BUCKET];
    let detail: string | undefined;
    if (targetPower || candidatePower) {
      const targetName = targetPower
        ? getGearItemName(targetPower)
        : 'No Power Weapon';
      const candidateName = candidatePower
        ? getGearItemName(candidatePower)
        : 'No Power Weapon';
      const sameNameDiffRoll =
        Boolean(targetPower) &&
        Boolean(candidatePower) &&
        targetName === candidateName &&
        effectiveInstanceId(targetPower) !==
          effectiveInstanceId(candidatePower);
      detail = sameNameDiffRoll
        ? `${targetName} (Different Roll)`
        : `${targetName} -> ${candidateName}`;
    }
    notes.push({
      kind: 'diff',
      category: 'Power Weapon',
      label: 'Different Power Weapon',
      detail,
    });
  }

  const statDiffs = Object.entries(item.statDiffs ?? {}).filter(
    ([key, value]) => key !== 'Power' && value !== 0,
  );
  if (statDiffs.length > 0) {
    notes.push({
      kind: 'diff',
      category: 'Class Stats',
      label: statDiffs
        .map(([name, delta]) => `${name} ${delta > 0 ? `+${delta}` : delta}`)
        .join(', '),
    });
  }

  return notes;
}
