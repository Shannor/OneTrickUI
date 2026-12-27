import type { GameMode } from '~/api';
import {
  DEFAULT_MAP_FILTER,
  DEFAULT_MAP_SORT,
  DEFAULT_MAP_SORT_DIR,
  type MapFilterTab,
  type MapSortDirection,
  type MapSortKey,
  type MapTelemetryFilterState,
} from '~/charts/map-telemetry/map-telemetry-types';
import {
  type GearFilterSelection,
  hasActiveGearFilter,
  writeGearFilters,
} from '~/lib/gear-filters';
import type { CustomTimeWindow, TimeWindow } from '~/lib/metrics';
import {
  METRICS_FROM_PARAM,
  METRICS_MAP_DIR_PARAM,
  METRICS_MAP_FILTER_PARAM,
  METRICS_MAP_SEARCH_PARAM,
  METRICS_MAP_SORT_PARAM,
  METRICS_MODE_PARAM,
  METRICS_TIME_PARAM,
  METRICS_TO_PARAM,
  METRICS_WEAPON_FRAME_PARAM,
  METRICS_WEAPON_TYPE_PARAM,
  parseGameMode,
} from '~/lib/query-params';

export const DEFAULT_METRICS_TIME: TimeWindow = 'all-time';
export const DEFAULT_METRICS_MODE: GameMode = 'allGameModes';

const VALID_TIME_WINDOWS = new Set<TimeWindow>([
  'last-hour',
  'last-3-hours',
  'last-6-hours',
  'one-day',
  'one-week',
  'one-month',
  'three-months',
  'six-months',
  'one-year',
  'all-time',
]);

const VALID_MAP_FILTERS = new Set<MapFilterTab>([
  'all',
  'strong',
  'swap',
  'multi',
]);

const VALID_MAP_SORT_KEYS = new Set<MapSortKey>([
  'count',
  'winPct',
  'kd',
  'kda',
]);

const VALID_MAP_SORT_DIRECTIONS = new Set<MapSortDirection>(['desc', 'asc']);

const STRICT_ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|([+-])(\d{2}):(\d{2})))?$/;

const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const MAX_SECOND = 59;
const MAX_MONTH = 12;

function getDaysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseStrictIsoDate(raw: string | null): Date | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  const match = STRICT_ISO_DATE_RE.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > MAX_MONTH) {
    return null;
  }
  if (day < 1 || day > getDaysInUtcMonth(year, month)) {
    return null;
  }

  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] !== undefined ? Number(match[6]) : 0;
    if (
      hour > MAX_HOUR ||
      minute > MAX_MINUTE ||
      second > MAX_SECOND
    ) {
      return null;
    }
  }

  if (match[8] !== undefined) {
    const tzHour = Number(match[8]);
    const tzMinute = Number(match[9]);
    if (tzHour > MAX_HOUR || tzMinute > MAX_MINUTE) {
      return null;
    }
  }

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function serializeIsoDate(date: Date): string {
  return date.toISOString().replace(/\.000Z$/, 'Z');
}

export function parseMetricsTimeFilter(
  searchParams: URLSearchParams,
): TimeWindow | CustomTimeWindow {
  const rawTime = searchParams.get(METRICS_TIME_PARAM)?.trim();
  if (rawTime && VALID_TIME_WINDOWS.has(rawTime as TimeWindow)) {
    return rawTime as TimeWindow;
  }

  const start = parseStrictIsoDate(searchParams.get(METRICS_FROM_PARAM));
  const end = parseStrictIsoDate(searchParams.get(METRICS_TO_PARAM));
  if (start && end && start.getTime() <= end.getTime()) {
    return { start, end };
  }

  return DEFAULT_METRICS_TIME;
}

export function writeMetricsTimeFilter(
  params: URLSearchParams,
  time: TimeWindow | CustomTimeWindow,
): void {
  if (typeof time === 'string') {
    params.delete(METRICS_TIME_PARAM);
    params.delete(METRICS_FROM_PARAM);
    params.delete(METRICS_TO_PARAM);
    if (time !== DEFAULT_METRICS_TIME) {
      params.set(METRICS_TIME_PARAM, time);
    }
    return;
  }

  const startMs = time.start.getTime();
  const endMs = time.end.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
    return;
  }

  params.delete(METRICS_TIME_PARAM);
  params.set(METRICS_FROM_PARAM, serializeIsoDate(time.start));
  params.set(METRICS_TO_PARAM, serializeIsoDate(time.end));
}

export function parseMetricsGameModeFilter(
  searchParams: URLSearchParams,
): GameMode {
  return parseGameMode(searchParams.get(METRICS_MODE_PARAM));
}

export function writeMetricsGameModeFilter(
  params: URLSearchParams,
  mode: GameMode,
): void {
  if (mode !== DEFAULT_METRICS_MODE) {
    params.set(METRICS_MODE_PARAM, mode);
  } else {
    params.delete(METRICS_MODE_PARAM);
  }
}

export function parseMapTelemetryFilters(
  searchParams: URLSearchParams,
): MapTelemetryFilterState {
  const rawFilter = searchParams.get(METRICS_MAP_FILTER_PARAM)?.trim();
  const rawSort = searchParams.get(METRICS_MAP_SORT_PARAM)?.trim();
  const rawDir = searchParams.get(METRICS_MAP_DIR_PARAM)?.trim();
  const rawSearch = searchParams.get(METRICS_MAP_SEARCH_PARAM) ?? '';

  const filter =
    rawFilter && VALID_MAP_FILTERS.has(rawFilter as MapFilterTab)
      ? (rawFilter as MapFilterTab)
      : DEFAULT_MAP_FILTER;
  const sortBy =
    rawSort && VALID_MAP_SORT_KEYS.has(rawSort as MapSortKey)
      ? (rawSort as MapSortKey)
      : DEFAULT_MAP_SORT;
  const sortDir =
    rawDir && VALID_MAP_SORT_DIRECTIONS.has(rawDir as MapSortDirection)
      ? (rawDir as MapSortDirection)
      : DEFAULT_MAP_SORT_DIR;
  const searchQuery = rawSearch.trim().length > 0 ? rawSearch : '';

  return {
    filter,
    sortBy,
    sortDir,
    searchQuery,
  };
}

export function writeMapTelemetryFilters(
  params: URLSearchParams,
  state: MapTelemetryFilterState,
): void {
  if (state.filter !== DEFAULT_MAP_FILTER) {
    params.set(METRICS_MAP_FILTER_PARAM, state.filter);
  } else {
    params.delete(METRICS_MAP_FILTER_PARAM);
  }

  if (state.sortBy !== DEFAULT_MAP_SORT) {
    params.set(METRICS_MAP_SORT_PARAM, state.sortBy);
  } else {
    params.delete(METRICS_MAP_SORT_PARAM);
  }

  if (state.sortDir !== DEFAULT_MAP_SORT_DIR) {
    params.set(METRICS_MAP_DIR_PARAM, state.sortDir);
  } else {
    params.delete(METRICS_MAP_DIR_PARAM);
  }

  if (state.searchQuery.trim().length > 0) {
    params.set(METRICS_MAP_SEARCH_PARAM, state.searchQuery);
  } else {
    params.delete(METRICS_MAP_SEARCH_PARAM);
  }
}

export function hasActiveMapTelemetryFilter(
  state: MapTelemetryFilterState,
): boolean {
  return (
    state.filter !== DEFAULT_MAP_FILTER ||
    state.sortBy !== DEFAULT_MAP_SORT ||
    state.sortDir !== DEFAULT_MAP_SORT_DIR ||
    state.searchQuery.trim().length > 0
  );
}

export function buildLoadoutMetricsShareSearch(
  searchParams: URLSearchParams,
): string {
  const clean = new URLSearchParams();
  writeMetricsTimeFilter(clean, parseMetricsTimeFilter(searchParams));
  writeMetricsGameModeFilter(clean, parseMetricsGameModeFilter(searchParams));
  writeMapTelemetryFilters(clean, parseMapTelemetryFilters(searchParams));
  const serialized = clean.toString();
  return serialized ? `?${serialized}` : '';
}

export interface MetricsWeaponFrameSelection {
  weaponType: string;
  frame: string;
}

export const EMPTY_METRICS_WEAPON_FRAME_SELECTION: MetricsWeaponFrameSelection =
  {
    weaponType: '',
    frame: '',
  };

export function parseMetricsWeaponFrameSelection(
  params: URLSearchParams,
): MetricsWeaponFrameSelection {
  const weaponType = params.get(METRICS_WEAPON_TYPE_PARAM)?.trim() ?? '';
  return {
    weaponType,
    frame: weaponType
      ? (params.get(METRICS_WEAPON_FRAME_PARAM)?.trim() ?? '')
      : '',
  };
}

export function writeMetricsWeaponFrameSelection(
  params: URLSearchParams,
  { weaponType, frame }: MetricsWeaponFrameSelection,
) {
  params.delete(METRICS_WEAPON_TYPE_PARAM);
  params.delete(METRICS_WEAPON_FRAME_PARAM);
  if (weaponType) {
    params.set(METRICS_WEAPON_TYPE_PARAM, weaponType);
    if (frame) params.set(METRICS_WEAPON_FRAME_PARAM, frame);
  }
}

export function buildCharacterMetricsShareSearch(options: {
  time: TimeWindow | CustomTimeWindow;
  gameMode: GameMode;
  gearFilters: GearFilterSelection;
  mapFilters: MapTelemetryFilterState;
  weaponFrameSelection?: MetricsWeaponFrameSelection;
  showBaseline?: boolean;
}): string {
  const clean = new URLSearchParams();
  writeMetricsTimeFilter(clean, options.time);
  writeMetricsGameModeFilter(clean, options.gameMode);

  writeGearFilters(clean, options.gearFilters);
  writeMapTelemetryFilters(clean, options.mapFilters);
  if (options.showBaseline && !hasActiveGearFilter(options.gearFilters)) {
    clean.set('view', 'all');
  }
  if (
    options.weaponFrameSelection &&
    !hasActiveGearFilter(options.gearFilters)
  ) {
    writeMetricsWeaponFrameSelection(clean, options.weaponFrameSelection);
  }

  const serialized = clean.toString();
  return serialized ? `?${serialized}` : '';
}
