import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFacetItem,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearWeaponSlot,
  applyWeaponFilterChanges,
  writeGearFilters,
} from '~/lib/gear-filters';

export interface WeaponTypeFrameOption {
  value: string;
  label: string;
  count: number;
  frames: readonly GearFacetItem[];
}

export type SlotWeaponTypeFrames = Partial<
  Record<GearWeaponSlot, readonly WeaponTypeFrameOption[]>
>;

export interface GearFilterChip {
  key: string;
  group: string;
  label: string;
  removeLabel?: string;
  clear: Partial<GearFilterSelection>;
}

export function rollLabel(
  roll: NonNullable<GearFilterOptions['weaponRolls']>[number],
): string {
  return roll.traitPerks.map(({ name }) => name).join(' + ');
}

export function resolveFrameLabel(
  slot: GearWeaponSlot,
  typeName: string,
  frameValue: string,
  options: GearFilterOptions,
  slotTypeFrames?: SlotWeaponTypeFrames,
): string {
  const fromOptions = options[slot].frames?.find(
    ({ value }) => value === frameValue,
  )?.label;
  if (fromOptions) return fromOptions;
  const fromTypeGroup = slotTypeFrames?.[slot]
    ?.find(({ value }) => value === typeName)
    ?.frames.find(({ value }) => value === frameValue)?.label;
  if (fromTypeGroup) return fromTypeGroup;
  const fromAnyGroup = slotTypeFrames?.[slot]
    ?.flatMap(({ frames }) => frames)
    .find(({ value }) => value === frameValue)?.label;
  return fromAnyGroup ?? `Frame ${frameValue}`;
}

export function getGearChips(
  filters: GearFilterSelection,
  options: GearFilterOptions,
  slotTypeFrames?: SlotWeaponTypeFrames,
): GearFilterChip[] {
  const chips: GearFilterChip[] = [];

  for (const slot of GEAR_WEAPON_SLOTS) {
    const group = GEAR_WEAPON_SLOT_LABELS[slot];
    const typeKey = `${slot}Type` as const;
    const frameKey = `${slot}Frame` as const;
    const { weapons } = options[slot];
    const weapon = weapons.find(({ value }) => value === filters[slot]);
    const hasWeapon = Boolean(weapon || filters[slot]);
    const typeValue = filters[typeKey];
    const frameValue = filters[frameKey] ?? '';

    if (!hasWeapon && typeValue && frameValue) {
      const frameLabel = resolveFrameLabel(
        slot,
        typeValue,
        frameValue,
        options,
        slotTypeFrames,
      );
      chips.push({
        key: `${slot}TypeFrame`,
        group,
        label: `${typeValue} · ${frameLabel}`,
        clear: applyWeaponFilterChanges(filters, {
          [slot]: '',
          [typeKey]: '',
          [frameKey]: '',
        }),
      });
      continue;
    }

    if (hasWeapon || typeValue) {
      const fallback = filters[slot] ? `Weapon ${filters[slot]}` : typeValue;
      chips.push({
        key: slot,
        group,
        label: weapon?.label ?? fallback,
        clear: applyWeaponFilterChanges(filters, { [slot]: '', [typeKey]: '' }),
      });
    }
    if (frameValue) {
      const frameLabel = resolveFrameLabel(
        slot,
        typeValue,
        frameValue,
        options,
        slotTypeFrames,
      );
      chips.push({
        key: frameKey,
        group,
        label: frameLabel,
        clear: { [frameKey]: '' },
      });
    }
  }

  const legacy = options.intrinsicFrames?.find(
    ({ value }) => value === filters.intrinsicFrame,
  );
  const exotic = options.exoticArmor.find(
    ({ value }) => value === filters.exoticArmor,
  );
  const roll = options.weaponRolls?.find(
    ({ rollKey }) => rollKey === filters.weaponRoll,
  );

  if (legacy || filters.intrinsicFrame) {
    chips.push({
      key: 'intrinsicFrame',
      group: 'Frame',
      label: legacy?.label ?? `Frame ${filters.intrinsicFrame}`,
      clear: { intrinsicFrame: '' },
    });
  }
  if (exotic || filters.exoticArmor) {
    chips.push({
      key: 'exoticArmor',
      group: 'Armor',
      label: exotic?.label ?? `Armor ${filters.exoticArmor}`,
      clear: { exoticArmor: '' },
    });
  }
  if (filters.traitPerk) {
    chips.push({
      key: 'traitPerk',
      group: 'Perk',
      label: filters.traitPerk,
      clear: { traitPerk: '' },
    });
  }
  if (roll) {
    chips.push({
      key: 'weaponRoll',
      group: 'Roll',
      label: rollLabel(roll),
      removeLabel: 'Clear selected roll',
      clear: { weaponRoll: '' },
    });
  }

  return chips;
}

export function serializeGearFilters(filters: GearFilterSelection): string {
  const params = new URLSearchParams();
  writeGearFilters(params, filters);
  return params.toString();
}
