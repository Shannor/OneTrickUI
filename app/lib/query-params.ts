import type { GameMode, GetSnapshotsData } from '~/api';

import {
  type SanitizeSearchParamsOptions,
  sanitizeSearchParams,
} from '../../server/query-guard.mjs';
import {
  parseLoadoutLibraryFilters,
  writeLoadoutLibraryFilters,
} from './loadout-library-filters';

export { sanitizeSearchParams };

export const MAX_SESSION_PAGE_SIZE = 30;
export const LOADOUT_MINIMUM_GAMES_OPTIONS = [0, 5, 10, 25, 50] as const;
export const LOADOUT_COMPARE_MODE_PARAM = 'compareMode';
export const LOADOUT_COMPARE_PARAM = 'compare';
export const MAX_COMPARED_LOADOUTS = 3;

export type LoadoutMinimumGamesOption =
  (typeof LOADOUT_MINIMUM_GAMES_OPTIONS)[number];

export type LoadoutSortByOption = NonNullable<
  GetSnapshotsData['query']['sortBy']
>;

export type SessionStatusFilter = 'all' | 'pending' | 'complete';

const STRICT_INTEGER_RE = /^-?\d+$/;

const VALID_MINIMUM_GAMES = new Set<number>(LOADOUT_MINIMUM_GAMES_OPTIONS);

export const SESSION_MODE_PARAM = 'mode';
export const SESSION_LOADOUT_PARAM = 'loadout';
export const METRICS_TIME_PARAM = 'time';
export const METRICS_FROM_PARAM = 'from';
export const METRICS_TO_PARAM = 'to';
export const METRICS_MODE_PARAM = 'mode';
export const METRICS_WEAPON_TYPE_PARAM = 'weaponType';
export const METRICS_WEAPON_FRAME_PARAM = 'weaponFrame';
export const METRICS_MAP_FILTER_PARAM = 'mapFilter';
export const METRICS_MAP_SORT_PARAM = 'mapSort';
export const METRICS_MAP_DIR_PARAM = 'mapDir';
export const METRICS_MAP_SEARCH_PARAM = 'mapSearch';

const VALID_GAME_MODES = new Set<GameMode>([
  'allGameModes',
  'quickplay',
  'competitive',
  'trials',
  'ironBanner',
]);

const VALID_SORT_BY = new Set<LoadoutSortByOption>([
  'created_at',
  'win_rate',
  'kd_ratio',
  'matches_played',
]);

const VALID_SESSION_STATUS_FILTERS = new Set<SessionStatusFilter>([
  'all',
  'pending',
  'complete',
]);

export function buildCleanSearchString(
  search: string,
  options?: SanitizeSearchParamsOptions,
): string {
  if (!search) {
    return '';
  }
  const clean = sanitizeSearchParams(search, options).toString();
  return clean ? `?${clean}` : '';
}

export function clampSessionCount(count: number, fallback = 10): number {
  const safeFallback = Math.min(
    MAX_SESSION_PAGE_SIZE,
    Math.max(1, Math.floor(fallback)),
  );
  if (!Number.isFinite(count) || count < 1) {
    return safeFallback;
  }
  return Math.min(MAX_SESSION_PAGE_SIZE, Math.floor(count));
}

export function parsePositivePage(raw: string | null | undefined): number {
  if (!raw) {
    return 1;
  }
  const trimmed = raw.trim();
  if (!STRICT_INTEGER_RE.test(trimmed)) {
    return 1;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

export function parseNonNegativePage(raw: string | null | undefined): number {
  if (!raw) {
    return 0;
  }
  const trimmed = raw.trim();
  if (!STRICT_INTEGER_RE.test(trimmed)) {
    return 0;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

export function parseMinimumGames(
  raw: string | null | undefined,
  defaultValue: LoadoutMinimumGamesOption = 5,
): LoadoutMinimumGamesOption {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return defaultValue;
  }
  const trimmed = raw.trim();
  if (!STRICT_INTEGER_RE.test(trimmed)) {
    return defaultValue;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || !VALID_MINIMUM_GAMES.has(parsed)) {
    return defaultValue;
  }
  return parsed as LoadoutMinimumGamesOption;
}

export function parseGameMode(raw: string | null | undefined): GameMode {
  if (raw && VALID_GAME_MODES.has(raw as GameMode)) {
    return raw as GameMode;
  }
  return 'allGameModes';
}

export function parseLoadoutSelection(value: string | null): string[] {
  return [...new Set((value ?? '').split(',').filter(Boolean))].slice(
    0,
    MAX_COMPARED_LOADOUTS,
  );
}

export function parseSortBy(
  raw: string | null | undefined,
): LoadoutSortByOption {
  if (raw && VALID_SORT_BY.has(raw as LoadoutSortByOption)) {
    return raw as LoadoutSortByOption;
  }
  return 'created_at';
}

export function parseSessionStatusFilter(
  raw: string | null | undefined,
): SessionStatusFilter {
  if (raw && VALID_SESSION_STATUS_FILTERS.has(raw as SessionStatusFilter)) {
    return raw as SessionStatusFilter;
  }
  return 'all';
}

function pickAllowedLoadoutParams(
  currentSearch: string,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
  includeLibraryFilters = false,
): URLSearchParams {
  const sanitized = sanitizeSearchParams(currentSearch);
  const filtered = new URLSearchParams();

  const minimum = parseMinimumGames(
    sanitized.get('minimum'),
    defaultMinimumGames,
  );
  if (minimum !== defaultMinimumGames) {
    filtered.set('minimum', minimum.toString());
  }

  const mode = parseGameMode(sanitized.get('mode'));
  if (mode !== 'allGameModes') {
    filtered.set('mode', mode);
  }

  const sortBy = parseSortBy(sanitized.get('sortBy'));
  if (sortBy !== 'created_at') {
    filtered.set('sortBy', sortBy);
  }

  const page = parsePositivePage(sanitized.get('page'));
  if (page > 1) {
    filtered.set('page', page.toString());
  }

  if (includeLibraryFilters) {
    writeLoadoutLibraryFilters(filtered, parseLoadoutLibraryFilters(sanitized));
  }

  const comparison = sanitized.get(LOADOUT_COMPARE_PARAM);
  if (comparison !== null) {
    filtered.set(
      LOADOUT_COMPARE_PARAM,
      parseLoadoutSelection(comparison).join(','),
    );
    const comparisonMode = sanitized.get(LOADOUT_COMPARE_MODE_PARAM);
    if (comparisonMode !== null) {
      filtered.set(LOADOUT_COMPARE_MODE_PARAM, parseGameMode(comparisonMode));
    }
    const map = sanitized.get('map');
    if (map !== null) filtered.set('map', map);
    const fireteam = sanitized.get('fireteam');
    if (fireteam !== null) filtered.set('fireteam', fireteam);
  }

  return filtered;
}

export function setLoadoutListFilter(
  params: URLSearchParams,
  key: 'mode' | 'minimum' | 'sortBy',
  val: string,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
): void {
  let value: string;
  if (key === 'mode') {
    value = parseGameMode(val);
  } else if (key === 'minimum') {
    value = parseMinimumGames(val, defaultMinimumGames).toString();
  } else {
    value = parseSortBy(val);
  }
  const defaultValue = {
    mode: 'allGameModes',
    minimum: defaultMinimumGames.toString(),
    sortBy: 'created_at',
  }[key];
  if (value === defaultValue) params.delete(key);
  else params.set(key, value);

  params.delete('page');
}

export function buildLoadoutsFilterUrl(
  currentSearch: string,
  pathname: string,
  key: 'mode' | 'minimum' | 'sortBy',
  val: string,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
): string {
  const params = pickAllowedLoadoutParams(currentSearch, defaultMinimumGames);

  setLoadoutListFilter(params, key, val, defaultMinimumGames);

  const query = params.toString();
  return query ? `?${query}` : pathname;
}

export function buildLoadoutsPageUrl(
  currentSearch: string,
  pathname: string,
  newPage: number,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
  includeLibraryFilters = false,
): string {
  const params = pickAllowedLoadoutParams(
    currentSearch,
    defaultMinimumGames,
    includeLibraryFilters,
  );
  if (newPage > 1) {
    params.set('page', newPage.toString());
  } else {
    params.delete('page');
  }

  const query = params.toString();
  return query ? `?${query}` : pathname;
}

export function buildLoadoutsShareSearch(
  currentSearch: string,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
): string {
  const params = pickAllowedLoadoutParams(
    currentSearch,
    defaultMinimumGames,
    true,
  );
  for (const key of [
    'page',
    LOADOUT_COMPARE_PARAM,
    LOADOUT_COMPARE_MODE_PARAM,
    'map',
    'fireteam',
  ]) {
    params.delete(key);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}
