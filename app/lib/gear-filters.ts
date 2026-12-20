export const GEAR_FILTER_PARAMS = {
  kinetic: 'kinetic',
  kineticType: 'kineticType',
  energy: 'energy',
  energyType: 'energyType',
  power: 'power',
  powerType: 'powerType',
  intrinsicFrame: 'intrinsicFrame',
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
  intrinsicFrame: string;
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
  intrinsicFrameHashes?: ReadonlySet<string>;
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
  intrinsicFrames?: readonly GearFacetItem[];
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

function validateFilter(value: string, choices?: ReadonlySet<string>): string {
  return choices?.has(value) ? value : '';
}

function parseIntrinsicFrameHash(value: string): string {
  const hash = value.trim();
  return /^[1-9]\d*$/.test(hash) ? hash : '';
}

function validateSlotFilters(
  weaponValue: string,
  weaponTypeValue: string,
  options: SlotFilterOptions,
) {
  const weapon = validateFilter(weaponValue, options.weaponHashes);
  const weaponType = weapon
    ? ''
    : validateFilter(weaponTypeValue, options.weaponTypeNames);
  return { weapon, weaponType };
}

export function parseGearFilters(params: URLSearchParams): GearFilterSelection {
  const keys = GEAR_FILTER_PARAMS;
  const read = (key: string) => params.get(key)?.trim() ?? '';
  return {
    kinetic: read(keys.kinetic),
    kineticType: read(keys.kineticType),
    energy: read(keys.energy),
    energyType: read(keys.energyType),
    power: read(keys.power),
    powerType: read(keys.powerType),
    intrinsicFrame: parseIntrinsicFrameHash(read(keys.intrinsicFrame)),
    exoticArmor: read(keys.exoticArmor),
    traitPerk: read(keys.traitPerk),
    weaponRoll: read(keys.weaponRoll),
  };
}

export function validateGearFilters(
  filters: GearFilterSelection,
  choices: GearFilterChoices,
): GearFilterSelection {
  const kinetic = validateSlotFilters(
    filters.kinetic,
    filters.kineticType,
    choices.kinetic,
  );
  const energy = validateSlotFilters(
    filters.energy,
    filters.energyType,
    choices.energy,
  );
  const power = validateSlotFilters(
    filters.power,
    filters.powerType,
    choices.power,
  );
  const weaponRoll = validateFilter(filters.weaponRoll, choices.weaponRollKeys);

  return {
    kinetic: kinetic.weapon,
    kineticType: kinetic.weaponType,
    energy: energy.weapon,
    energyType: energy.weaponType,
    power: power.weapon,
    powerType: power.weaponType,
    intrinsicFrame: validateFilter(
      parseIntrinsicFrameHash(filters.intrinsicFrame),
      choices.intrinsicFrameHashes,
    ),
    exoticArmor: validateFilter(filters.exoticArmor, choices.exoticArmorHashes),
    traitPerk: weaponRoll
      ? ''
      : validateFilter(filters.traitPerk, choices.traitPerkNames),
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
  const intrinsicFrame = parseIntrinsicFrameHash(filters.intrinsicFrame ?? '');
  if (intrinsicFrame) {
    params.set(keys.intrinsicFrame, intrinsicFrame);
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
