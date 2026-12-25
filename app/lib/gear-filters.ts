export const GEAR_FILTER_PARAMS = {
  kinetic: 'kinetic',
  kineticType: 'kineticType',
  energy: 'energy',
  energyType: 'energyType',
  power: 'power',
  powerType: 'powerType',
  intrinsicFrame: 'intrinsicFrame',
  kineticFrame: 'kineticFrame',
  energyFrame: 'energyFrame',
  powerFrame: 'powerFrame',
  exoticArmor: 'exotic',
  traitPerk: 'perk',
  weaponRoll: 'roll',
} as const;

export const GEAR_WEAPON_SLOTS = ['kinetic', 'energy', 'power'] as const;
export type GearWeaponSlot = (typeof GEAR_WEAPON_SLOTS)[number];
export type SlotFrameKey = `${GearWeaponSlot}Frame`;

export const GEAR_WEAPON_SLOT_LABELS = {
  kinetic: 'Kinetic',
  energy: 'Energy',
  power: 'Power',
} satisfies Record<GearWeaponSlot, string>;

const WEAPON_FILTER_KEYS = [
  'kinetic',
  'kineticType',
  'kineticFrame',
  'energy',
  'energyType',
  'energyFrame',
  'power',
  'powerType',
  'powerFrame',
  'intrinsicFrame',
] as const;

export type WeaponFilterChanges = Partial<
  Pick<GearFilterSelection, (typeof WEAPON_FILTER_KEYS)[number]>
>;

export interface GearFrameFilter {
  key: SlotFrameKey | 'intrinsicFrame';
  slot?: GearWeaponSlot;
  hash: string;
}

export interface GearFilterSelection {
  kinetic: string;
  kineticType: string;
  energy: string;
  energyType: string;
  power: string;
  powerType: string;
  intrinsicFrame: string;
  kineticFrame?: string;
  energyFrame?: string;
  powerFrame?: string;
  exoticArmor: string;
  traitPerk: string;
  weaponRoll: string;
}

interface SlotFilterOptions {
  weaponHashes: ReadonlySet<string>;
  weaponTypeNames: ReadonlySet<string>;
  frameHashes?: ReadonlySet<string>;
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
  frames?: readonly GearFacetItem[];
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
    weaponName?: string;
    matchCount?: number;
    traitPerks: readonly { name: string }[];
  }[];
}

export function formatGearCount(count: number, unit: GearCountUnit): string {
  if (count === 1) return `${count} ${unit}`;
  return `${count} ${unit === 'match' ? 'matches' : 'loadouts'}`;
}

function validateFilter(value: string, choices?: ReadonlySet<string>): string {
  return choices?.has(value) ? value : '';
}

function parsePositiveDecimalHash(value: string): string {
  const hash = value.trim();
  return /^[1-9]\d*$/.test(hash) ? hash : '';
}

export function getGearFrameFilters(
  filters: Partial<GearFilterSelection>,
): GearFrameFilter[] {
  const frames: GearFrameFilter[] = [];
  for (const slot of GEAR_WEAPON_SLOTS) {
    const key = `${slot}Frame` as const;
    const hash = parsePositiveDecimalHash(filters[key] ?? '');
    if (hash) {
      frames.push({ key, slot, hash });
    }
  }
  const legacyHash = parsePositiveDecimalHash(filters.intrinsicFrame ?? '');
  if (frames.length === 0 && legacyHash) {
    frames.push({ key: 'intrinsicFrame', hash: legacyHash });
  }
  return frames;
}

function validateSlotFilters(
  weaponValue: string,
  weaponTypeValue: string,
  options: SlotFilterOptions,
  preserveUnmatchedShared = false,
) {
  const weapon = preserveUnmatchedShared
    ? parsePositiveDecimalHash(weaponValue)
    : validateFilter(weaponValue, options.weaponHashes);
  let weaponType = '';
  if (!weapon) {
    weaponType = preserveUnmatchedShared
      ? weaponTypeValue.trim()
      : validateFilter(weaponTypeValue, options.weaponTypeNames);
  }
  return { weapon, weaponType };
}

export function parseGearFilters(params: URLSearchParams): GearFilterSelection {
  const keys = GEAR_FILTER_PARAMS;
  const read = (key: string) => params.get(key)?.trim() ?? '';
  const filters: GearFilterSelection = {
    kinetic: read(keys.kinetic),
    kineticType: read(keys.kineticType),
    energy: read(keys.energy),
    energyType: read(keys.energyType),
    power: read(keys.power),
    powerType: read(keys.powerType),
    intrinsicFrame: parsePositiveDecimalHash(read(keys.intrinsicFrame)),
    exoticArmor: read(keys.exoticArmor),
    traitPerk: read(keys.traitPerk),
    weaponRoll: read(keys.weaponRoll),
  };
  for (const slot of GEAR_WEAPON_SLOTS) {
    const key = `${slot}Frame` as const;
    const hash = parsePositiveDecimalHash(read(keys[key]));
    if (hash) {
      filters[key] = hash;
    }
  }
  return filters;
}

export interface ValidateGearFiltersOptions {
  preserveUnmatchedShared?: boolean;
}

export function validateGearFilters(
  filters: GearFilterSelection,
  choices: GearFilterChoices,
  { preserveUnmatchedShared = false }: ValidateGearFiltersOptions = {},
): GearFilterSelection {
  const kinetic = validateSlotFilters(
    filters.kinetic,
    filters.kineticType,
    choices.kinetic,
    preserveUnmatchedShared,
  );
  const energy = validateSlotFilters(
    filters.energy,
    filters.energyType,
    choices.energy,
    preserveUnmatchedShared,
  );
  const power = validateSlotFilters(
    filters.power,
    filters.powerType,
    choices.power,
    preserveUnmatchedShared,
  );
  const weaponRoll = validateFilter(filters.weaponRoll, choices.weaponRollKeys);
  const intrinsicHash = parsePositiveDecimalHash(filters.intrinsicFrame);
  const exoticHash = preserveUnmatchedShared
    ? parsePositiveDecimalHash(filters.exoticArmor)
    : validateFilter(filters.exoticArmor, choices.exoticArmorHashes);
  let traitPerk = '';
  if (!weaponRoll) {
    traitPerk = preserveUnmatchedShared
      ? filters.traitPerk.trim()
      : validateFilter(filters.traitPerk, choices.traitPerkNames);
  }

  const validated: GearFilterSelection = {
    kinetic: kinetic.weapon,
    kineticType: kinetic.weaponType,
    energy: energy.weapon,
    energyType: energy.weaponType,
    power: power.weapon,
    powerType: power.weaponType,
    intrinsicFrame: preserveUnmatchedShared
      ? intrinsicHash
      : validateFilter(intrinsicHash, choices.intrinsicFrameHashes),
    exoticArmor: exoticHash,
    traitPerk,
    weaponRoll,
  };
  for (const slot of GEAR_WEAPON_SLOTS) {
    const key = `${slot}Frame` as const;
    const rawFrameHash = parsePositiveDecimalHash(filters[key] ?? '');
    const hash = preserveUnmatchedShared
      ? rawFrameHash
      : validateFilter(rawFrameHash, choices[slot].frameHashes);
    if (hash) {
      validated[key] = hash;
      validated.intrinsicFrame = '';
    }
  }
  return validated;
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
  for (const { key, hash } of getGearFrameFilters(filters)) {
    params.set(keys[key], hash);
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

export function buildGearHandoffSearch(options: {
  mode?: string;
  minimum?: number;
  gear: Partial<GearFilterSelection>;
  breakdown?: { weaponType: string; frame: string };
}): string {
  const params = new URLSearchParams();
  if (options.mode && options.mode !== 'allGameModes') {
    params.set('mode', options.mode);
  }
  if (options.minimum !== undefined) {
    params.set('minimum', String(options.minimum));
  }
  if (options.breakdown?.weaponType) {
    params.set('weaponType', options.breakdown.weaponType);
    if (options.breakdown.frame) {
      params.set('weaponFrame', options.breakdown.frame);
    }
  } else {
    writeGearFilters(params, {
      ...options.gear,
      intrinsicFrame: '',
      weaponRoll: '',
    });
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function applyWeaponFilterChanges(
  current: GearFilterSelection,
  changes: WeaponFilterChanges,
): GearFilterSelection {
  const filters = { ...current, ...changes };
  if (GEAR_WEAPON_SLOTS.some((slot) => filters[`${slot}Frame`])) {
    filters.intrinsicFrame = '';
  }
  if (
    GEAR_WEAPON_SLOTS.some(
      (slot) =>
        filters[slot] !== current[slot] ||
        filters[`${slot}Type`] !== current[`${slot}Type`],
    )
  ) {
    filters.weaponRoll = '';
  }
  return filters;
}
