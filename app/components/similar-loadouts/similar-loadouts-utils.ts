import type {
  ArmorSetBonusSummary,
  CharacterSnapshot,
  ComparisonPerk,
  SimilarSnapshotItem,
  SlotComparison,
} from '~/api';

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
  if (
    item.weaponTraits &&
    (!item.weaponTraits.kinetic.available ||
      !item.weaponTraits.kinetic.match ||
      !item.weaponTraits.energy.available ||
      !item.weaponTraits.energy.match)
  ) {
    return false;
  }
  if (
    item.armorSets &&
    (!item.armorSets.available || !item.armorSets.bonusMatch)
  ) {
    return false;
  }
  if (
    item.subclass &&
    (!item.subclass.super.available ||
      !item.subclass.super.match ||
      !item.subclass.aspects.available ||
      !item.subclass.aspects.match ||
      !item.subclass.fragments.available ||
      !item.subclass.fragments.match)
  ) {
    return false;
  }

  return true;
}

export function formatComparisonPerkNames(perks?: ComparisonPerk[]): string {
  if (!perks || perks.length === 0) return 'None';
  return perks.map((perk) => perk.name || `Plug ${perk.hash}`).join(', ');
}

export function formatArmorSetSummaryList(
  sets?: ArmorSetBonusSummary[],
): string {
  if (!sets || sets.length === 0) return 'None';
  return sets.map((set) => `${set.setName} (${set.pieceCount}pc)`).join(' + ');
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
  item: SimilarSnapshotItem,
): ComparisonNote[] {
  const notes: ComparisonNote[] = [];

  if (!item.exoticArmorMatch) {
    notes.push({
      kind: 'diff',
      category: 'Exotic Armor',
      label: 'Different Exotic Armor',
    });
  }

  if (item.weaponTraits) {
    addSlotComparisonNote(
      notes,
      'Kinetic Traits',
      item.weaponTraits.kinetic,
    );
    addSlotComparisonNote(notes, 'Energy Traits', item.weaponTraits.energy);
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
    } else if (!item.armorSets.bonusMatch) {
      notes.push({
        kind: 'diff',
        category: 'Armor Set Bonuses',
        label: 'Armor Set Bonuses Differ',
        detail: `${formatArmorSetSummaryList(item.armorSets.targetSets)} -> ${formatArmorSetSummaryList(item.armorSets.candidateSets)}`,
      });
    } else if (!item.armorSets.pieceMatch) {
      notes.push({
        kind: 'diff',
        category: 'Armor Set Pieces',
        label: 'Armor Set Piece Counts Differ',
        detail: `${formatArmorSetSummaryList(item.armorSets.targetSets)} -> ${formatArmorSetSummaryList(item.armorSets.candidateSets)}`,
      });
    }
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
  }

  if (!item.powerWeaponMatch) {
    notes.push({
      kind: 'diff',
      category: 'Power Weapon',
      label: 'Different Power Weapon',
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
