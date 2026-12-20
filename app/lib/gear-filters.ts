export const GEAR_FILTER_PARAMS = {
  kinetic: 'kinetic',
  kineticType: 'kineticType',
  energy: 'energy',
  energyType: 'energyType',
  power: 'power',
  powerType: 'powerType',
  exoticArmor: 'exotic',
  traitPerk: 'perk',
  weaponRoll: 'roll',
} as const;

export interface GearFilterSelection {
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

interface SlotFilterOptions {
  weaponHashes: ReadonlySet<string>;
  weaponTypeNames: ReadonlySet<string>;
}

export interface GearFilterChoices {
  kinetic: SlotFilterOptions;
  energy: SlotFilterOptions;
  power: SlotFilterOptions;
  exoticArmorHashes: ReadonlySet<string>;
  traitPerkNames: ReadonlySet<string>;
  weaponRollKeys?: ReadonlySet<string>;
}

export type GearCountUnit = 'match' | 'loadout';

export interface GearFacetItem {
  value: string;
  label: string;
  subtitle?: string;
  icon?: string;
  darkIconBackdrop?: boolean;
  tierType?: number;
  count: number;
}

export interface GearSlotOptions {
  weapons: readonly GearFacetItem[];
  weaponTypes: readonly GearFacetItem[];
}

export interface GearFilterOptions {
  kinetic: GearSlotOptions;
  energy: GearSlotOptions;
  power: GearSlotOptions;
  exoticArmor: readonly GearFacetItem[];
  traitPerks: readonly GearFacetItem[];
  weaponRolls?: readonly {
    rollKey: string;
    traitPerks: readonly { name: string }[];
  }[];
}

export function formatGearCount(count: number, unit: GearCountUnit): string {
  const label = count === 1 ? unit : unit === 'match' ? 'matches' : 'loadouts';
  return `${count} ${label}`;
}

function readValidFilter(
  params: URLSearchParams,
  key: string,
  choices?: ReadonlySet<string>,
): string {
  const value = params.get(key)?.trim() ?? '';
  return choices?.has(value) ? value : '';
}

function parseSlotFilters(
  params: URLSearchParams,
  weaponKey: string,
  typeKey: string,
  options: SlotFilterOptions,
) {
  const weapon = readValidFilter(params, weaponKey, options.weaponHashes);
  const weaponType = weapon
    ? ''
    : readValidFilter(params, typeKey, options.weaponTypeNames);
  return { weapon, weaponType };
}

export function parseGearFilters(
  params: URLSearchParams,
  choices: GearFilterChoices,
): GearFilterSelection {
  const keys = GEAR_FILTER_PARAMS;
  const kinetic = parseSlotFilters(
    params,
    keys.kinetic,
    keys.kineticType,
    choices.kinetic,
  );
  const energy = parseSlotFilters(
    params,
    keys.energy,
    keys.energyType,
    choices.energy,
  );
  const power = parseSlotFilters(
    params,
    keys.power,
    keys.powerType,
    choices.power,
  );
  const weaponRoll = readValidFilter(
    params,
    keys.weaponRoll,
    choices.weaponRollKeys,
  );

  return {
    kinetic: kinetic.weapon,
    kineticType: kinetic.weaponType,
    energy: energy.weapon,
    energyType: energy.weaponType,
    power: power.weapon,
    powerType: power.weaponType,
    exoticArmor: readValidFilter(
      params,
      keys.exoticArmor,
      choices.exoticArmorHashes,
    ),
    traitPerk: weaponRoll
      ? ''
      : readValidFilter(params, keys.traitPerk, choices.traitPerkNames),
    weaponRoll,
  };
}

export function writeGearFilters(
  params: URLSearchParams,
  filters: Partial<GearFilterSelection>,
): void {
  const keys = GEAR_FILTER_PARAMS;
  for (const key of Object.values(keys)) {
    params.delete(key);
  }

  if (filters.kinetic) {
    params.set(keys.kinetic, filters.kinetic);
  } else if (filters.kineticType) {
    params.set(keys.kineticType, filters.kineticType);
  }
  if (filters.energy) {
    params.set(keys.energy, filters.energy);
  } else if (filters.energyType) {
    params.set(keys.energyType, filters.energyType);
  }
  if (filters.power) {
    params.set(keys.power, filters.power);
  } else if (filters.powerType) {
    params.set(keys.powerType, filters.powerType);
  }
  if (filters.exoticArmor) {
    params.set(keys.exoticArmor, filters.exoticArmor);
  }
  if (filters.weaponRoll) {
    params.set(keys.weaponRoll, filters.weaponRoll);
  } else if (filters.traitPerk) {
    params.set(keys.traitPerk, filters.traitPerk);
  }
}

export function hasActiveGearFilter(filters: GearFilterSelection): boolean {
  return Object.values(filters).some(Boolean);
}
