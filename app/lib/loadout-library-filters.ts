import type {
  GameMode,
  GetSnapshotsData,
  SnapshotFacetOptions,
  SnapshotLibraryFacets,
  SnapshotTypeFrameFacet,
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
import {
  EMPTY_METRICS_WEAPON_FRAME_SELECTION,
  type MetricsWeaponFrameSelection,
  parseMetricsWeaponFrameSelection,
  writeMetricsWeaponFrameSelection,
} from './metrics-url-filters';
import {
  METRICS_WEAPON_FRAME_PARAM,
  METRICS_WEAPON_TYPE_PARAM,
} from './query-params';

type SnapshotQuery = GetSnapshotsData['query'];

export type LoadoutSortDirection = NonNullable<SnapshotQuery['sortDir']>;

export interface LoadoutLibraryFilters {
  search: string;
  sortDir: LoadoutSortDirection;
  gear: GearFilterSelection;
  weaponBreakdown: MetricsWeaponFrameSelection;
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

  const weaponBreakdown = hasActiveGearFilter(gear)
    ? EMPTY_METRICS_WEAPON_FRAME_SELECTION
    : parseMetricsWeaponFrameSelection(params);

  return {
    search: params.get('search')?.trim() ?? '',
    sortDir: parseLoadoutSortDirection(params.get('sortDir')),
    gear,
    weaponBreakdown,
  };
}

export function hasLoadoutSlotFrame(gear: GearFilterSelection): boolean {
  return GEAR_WEAPON_SLOTS.some((slot) => Boolean(gear[`${slot}Frame`]));
}

export function writeLoadoutLibraryFilters(
  params: URLSearchParams,
  { search, sortDir, gear, weaponBreakdown }: LoadoutLibraryFilters,
): void {
  params.delete('search');
  params.delete('sortDir');
  if (search) params.set('search', search);
  if (sortDir !== 'desc') params.set('sortDir', sortDir);
  if (weaponBreakdown.weaponType) {
    writeGearFilters(params, {});
    writeMetricsWeaponFrameSelection(params, weaponBreakdown);
  } else {
    writeGearFilters(params, { ...gear, weaponRoll: '' });
    writeMetricsWeaponFrameSelection(
      params,
      EMPTY_METRICS_WEAPON_FRAME_SELECTION,
    );
  }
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
    Boolean(filters.weaponBreakdown.weaponType) ||
    gameMode !== 'allGameModes' ||
    minimumGames > defaultMinimumGames
  );
}

export function clearLoadoutLibraryFilters(params: URLSearchParams): void {
  params.delete('mode');
  params.delete('minimum');
  params.delete('page');
  params.delete('search');
  params.delete(METRICS_WEAPON_TYPE_PARAM);
  params.delete(METRICS_WEAPON_FRAME_PARAM);
  for (const key of Object.values(GEAR_FILTER_PARAMS)) {
    params.delete(key);
  }
}

export type LoadoutLibraryEmptyKind =
  | 'none'
  | 'past_last_page'
  | 'empty_library'
  | 'filtered_empty'
  | 'minimum_only';

export interface LoadoutLibraryViewState {
  hasActiveFilters: boolean;
  hasHiddenByMinimum: boolean;
  showResultStrip: boolean;
  showStripActions: boolean;
  emptyKind: LoadoutLibraryEmptyKind;
}

function resolveEmptyKind({
  itemCount,
  page,
  totalCount,
  unfilteredTotalCount,
  minimumGames,
  hasActiveFilters,
}: {
  itemCount: number;
  page: number;
  totalCount?: number;
  unfilteredTotalCount?: number;
  minimumGames: number;
  hasActiveFilters: boolean;
}): LoadoutLibraryEmptyKind {
  if (itemCount > 0) return 'none';
  if (page > 1 && (totalCount ?? 0) > 0) return 'past_last_page';
  if (unfilteredTotalCount === 0) return 'empty_library';
  if (hasActiveFilters) return 'filtered_empty';
  if (minimumGames > 0) return 'minimum_only';
  return 'empty_library';
}

export function resolveLoadoutLibraryViewState({
  library,
  libraryError,
  gameMode,
  minimumGames,
  defaultMinimumGames,
  page,
  itemCount,
  totalCount,
  unfilteredTotalCount,
}: {
  library?: LoadoutLibraryFilters;
  libraryError?: 'request' | 'slot-frames';
  gameMode: GameMode;
  minimumGames: number;
  defaultMinimumGames: number;
  page: number;
  itemCount: number;
  totalCount?: number;
  unfilteredTotalCount?: number;
}): LoadoutLibraryViewState {
  if (!library) {
    return {
      hasActiveFilters: false,
      hasHiddenByMinimum: false,
      showResultStrip: false,
      showStripActions: false,
      emptyKind: itemCount === 0 ? 'empty_library' : 'none',
    };
  }

  const hasActiveFilters = hasActiveLoadoutLibraryFilters(
    library,
    gameMode,
    minimumGames,
    defaultMinimumGames,
  );
  const hasHiddenByMinimum =
    minimumGames > 0 &&
    totalCount !== undefined &&
    unfilteredTotalCount !== undefined &&
    totalCount < unfilteredTotalCount;

  if (libraryError) {
    return {
      hasActiveFilters,
      hasHiddenByMinimum,
      showResultStrip: false,
      showStripActions: false,
      emptyKind: 'none',
    };
  }

  const emptyKind = resolveEmptyKind({
    itemCount,
    page,
    totalCount,
    unfilteredTotalCount,
    minimumGames,
    hasActiveFilters,
  });

  return {
    hasActiveFilters,
    hasHiddenByMinimum,
    showResultStrip: totalCount !== undefined || hasActiveFilters,
    showStripActions:
      emptyKind !== 'filtered_empty' && emptyKind !== 'minimum_only',
    emptyKind,
  };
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

function toTypeFrameGroups(
  groups: readonly SnapshotTypeFrameFacet[] = [],
) {
  return groups.map(({ value, label, count, frames }) => ({
    value,
    label,
    count,
    frames: toFacetItems(frames).map((frame) => ({
      ...frame,
      darkIconBackdrop: true,
    })),
  }));
}

export function toLoadoutSlotTypeFrames(
  facets: SnapshotLibraryFacets | undefined,
) {
  return {
    kinetic: toTypeFrameGroups(facets?.kineticTypeFrames),
    energy: toTypeFrameGroups(facets?.energyTypeFrames),
    power: toTypeFrameGroups(facets?.powerTypeFrames),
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
