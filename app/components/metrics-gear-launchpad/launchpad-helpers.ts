import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearWeaponSlot,
} from '~/lib/gear-filters';

const MAX_QUICK_WEAPONS = 3;

export interface QuickFilterShortcut {
  key: string;
  group: string;
  label: string;
  count: number;
  icon?: string;
  tierType?: number;
  filters: Partial<GearFilterSelection>;
}

function compareShortcutsByCountAndLabel(
  a: QuickFilterShortcut,
  b: QuickFilterShortcut,
): number {
  return b.count - a.count || a.label.localeCompare(b.label);
}

function toSlotWeaponShortcuts(
  slot: GearWeaponSlot,
  options: GearFilterOptions,
): QuickFilterShortcut[] {
  const group = GEAR_WEAPON_SLOT_LABELS[slot];
  return options[slot].weapons.map((weapon) => ({
    key: `${slot}:${weapon.value}`,
    group,
    label: weapon.label,
    count: weapon.count,
    icon: weapon.icon,
    tierType: weapon.tierType,
    filters: { [slot]: weapon.value },
  }));
}

export function deriveQuickFilters(
  options: GearFilterOptions,
): QuickFilterShortcut[] {
  const shortcuts: QuickFilterShortcut[] = [];
  const topExotic = options.exoticArmor[0];
  if (topExotic) {
    shortcuts.push({
      key: `exotic:${topExotic.value}`,
      group: 'Armor',
      label: topExotic.label,
      count: topExotic.count,
      icon: topExotic.icon,
      tierType: topExotic.tierType,
      filters: { exoticArmor: topExotic.value },
    });
  }

  const primaryWeapons = [
    ...toSlotWeaponShortcuts('kinetic', options),
    ...toSlotWeaponShortcuts('energy', options),
  ].sort(compareShortcutsByCountAndLabel);

  const weaponShortcuts = primaryWeapons.slice(0, MAX_QUICK_WEAPONS);
  if (weaponShortcuts.length < MAX_QUICK_WEAPONS) {
    const powerWeapons = toSlotWeaponShortcuts('power', options).sort(
      compareShortcutsByCountAndLabel,
    );
    weaponShortcuts.push(
      ...powerWeapons.slice(0, MAX_QUICK_WEAPONS - weaponShortcuts.length),
    );
  }

  return [...shortcuts, ...weaponShortcuts];
}

export function pruneDraftToOptions(
  draft: GearFilterSelection,
  options: GearFilterOptions,
): GearFilterSelection {
  const next = { ...draft };
  for (const slot of GEAR_WEAPON_SLOTS) {
    const weapon = next[slot];
    if (
      weapon &&
      !options[slot].weapons.some((item) => item.value === weapon)
    ) {
      next[slot] = '';
    }
    const weaponType = next[`${slot}Type`];
    if (
      weaponType &&
      !options[slot].weaponTypes.some((item) => item.value === weaponType)
    ) {
      next[`${slot}Type`] = '';
    }
  }
  if (
    next.exoticArmor &&
    !options.exoticArmor.some((item) => item.value === next.exoticArmor)
  ) {
    next.exoticArmor = '';
  }
  return next;
}
