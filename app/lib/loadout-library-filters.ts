import type {
  GameMode,
  GetSnapshotsData,
  SnapshotFacetOptions,
  SnapshotLibraryFacets,
} from '~/api';

import {
  GEAR_FILTER_PARAMS,
  GEAR_WEAPON_SLOTS,
  type GearFacetItem,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearWeaponSlot,
  hasActiveGearFilter,
  parseGearFilters,
  writeGearFilters,
} from './gear-filters';

type SnapshotQuery = GetSnapshotsData['query'];

export type LoadoutSortDirection = NonNullable<SnapshotQuery['sortDir']>;

export interface LoadoutLibraryFilters {
  search: string;
  sortDir: LoadoutSortDirection;
  gear: GearFilterSelection;
}

function parseSnapshotGearHash(value: string): string {
  return /^[1-9]\d{0,9}$/.test(value) ? value : '';
}

export function parseLoadoutSortDirection(
  value: string | null,
): LoadoutSortDirection {
  return value === 'asc' ? 'asc' : 'desc';
}

export function parseLoadoutLibraryFilters(
  params: URLSearchParams,
): LoadoutLibraryFilters {
  const gear = parseGearFilters(params);

  for (const slot of GEAR_WEAPON_SLOTS) {
    const weapon = parseSnapshotGearHash(gear[slot]);
    const frameKey = `${slot}Frame` as const;
    gear[slot] = weapon;
    if (weapon) gear[`${slot}Type`] = '';
    gear[frameKey] = parseSnapshotGearHash(gear[frameKey] ?? '');
  }
  gear.exoticArmor = parseSnapshotGearHash(gear.exoticArmor);
  gear.intrinsicFrame = hasLoadoutSlotFrame(gear)
    ? ''
    : parseSnapshotGearHash(gear.intrinsicFrame);
  gear.weaponRoll = '';

  return {
    search: params.get('search')?.trim() ?? '',
    sortDir: parseLoadoutSortDirection(params.get('sortDir')),
    gear,
  };
}

export function hasLoadoutSlotFrame(gear: GearFilterSelection): boolean {
  return GEAR_WEAPON_SLOTS.some((slot) => Boolean(gear[`${slot}Frame`]));
}

export function writeLoadoutLibraryFilters(
  params: URLSearchParams,
  { search, sortDir, gear }: LoadoutLibraryFilters,
): void {
  params.delete('search');
  params.delete('sortDir');
  if (search) params.set('search', search);
  if (sortDir !== 'desc') params.set('sortDir', sortDir);
  writeGearFilters(params, { ...gear, weaponRoll: '' });
}

export function buildLoadoutLibraryQuery(
  filters: LoadoutLibraryFilters,
): Partial<SnapshotQuery> {
  const params = new URLSearchParams();
  writeLoadoutLibraryFilters(params, filters);
  return Object.fromEntries(params);
}

export function hasLoadoutSlotFrameFacets(
  facets: SnapshotLibraryFacets | undefined,
): boolean {
  return GEAR_WEAPON_SLOTS.some((slot) =>
    Array.isArray(facets?.[`${slot}Frame`]),
  );
}

export function hasActiveLoadoutLibraryFilters(
  filters: LoadoutLibraryFilters,
  gameMode: GameMode,
  minimumGames: number,
  defaultMinimumGames: number,
): boolean {
  return (
    Boolean(filters.search) ||
    hasActiveGearFilter(filters.gear) ||
    gameMode !== 'allGameModes' ||
    minimumGames > defaultMinimumGames
  );
}

export function clearLoadoutLibraryFilters(params: URLSearchParams): void {
  params.delete('mode');
  params.delete('minimum');
  params.delete('page');
  params.delete('search');
  for (const key of Object.values(GEAR_FILTER_PARAMS)) {
    params.delete(key);
  }
}

function toFacetItems(facets: SnapshotFacetOptions = []): GearFacetItem[] {
  return facets.map(({ value, label, count, icon, tierType }) => ({
    value,
    label,
    count,
    icon,
    tierType,
  }));
}

function toSlotOptions(
  facets: SnapshotLibraryFacets | undefined,
  slot: GearWeaponSlot,
) {
  return {
    weapons: toFacetItems(facets?.[slot]),
    weaponTypes: toFacetItems(facets?.[`${slot}Type`]),
    frames: toFacetItems(facets?.[`${slot}Frame`]),
  };
}

export function toLoadoutGearOptions(
  facets: SnapshotLibraryFacets | undefined,
): GearFilterOptions {
  return {
    kinetic: toSlotOptions(facets, 'kinetic'),
    energy: toSlotOptions(facets, 'energy'),
    power: toSlotOptions(facets, 'power'),
    exoticArmor: toFacetItems(facets?.exotic),
    traitPerks: toFacetItems(facets?.perk),
    intrinsicFrames: toFacetItems(facets?.intrinsicFrame),
  };
}
