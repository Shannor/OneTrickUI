import type { GameMode } from '~/api';

export const MAX_SESSION_PAGE_SIZE = 30;
export const LOADOUT_MINIMUM_GAMES_OPTIONS = [0, 5, 10, 25, 50] as const;

export type LoadoutMinimumGamesOption =
  (typeof LOADOUT_MINIMUM_GAMES_OPTIONS)[number];

export type LoadoutSortByOption =
  'created_at' | 'win_rate' | 'kd_ratio' | 'matches_played';

export type SessionStatusFilter = 'all' | 'pending' | 'complete';

const LEADING_AMP_ENTITY_RE = /^(?:amp;)+/i;
const STRICT_INTEGER_RE = /^-?\d+$/;

const VALID_MINIMUM_GAMES = new Set<number>(LOADOUT_MINIMUM_GAMES_OPTIONS);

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

const DEFAULT_CSV_LIST_KEYS = new Set(['teammate', 'excludeTeammate']);

export function sanitizeSearchParams(
  input: string | URLSearchParams,
  options?: { csvListKeys?: ReadonlySet<string> },
): URLSearchParams {
  const source =
    typeof input === 'string' ? new URLSearchParams(input) : input;
  const csvListKeys = options?.csvListKeys ?? DEFAULT_CSV_LIST_KEYS;

  const orderedEntries: Array<[string, string]> = [];
  const singleKeyIndex = new Map<string, number>();
  const csvKeyState = new Map<
    string,
    { index: number; values: string[]; seen: Set<string> }
  >();

  for (const [rawKey, value] of source.entries()) {
    const cleanKey = rawKey.replace(LEADING_AMP_ENTITY_RE, '');
    if (!cleanKey) {
      continue;
    }

    if (csvListKeys.has(cleanKey)) {
      let state = csvKeyState.get(cleanKey);
      if (!state) {
        state = {
          index: orderedEntries.length,
          values: [],
          seen: new Set(),
        };
        csvKeyState.set(cleanKey, state);
        orderedEntries.push([cleanKey, '']);
      }
      for (const item of value.split(',')) {
        if (!item || state.seen.has(item)) {
          continue;
        }
        state.seen.add(item);
        state.values.push(item);
      }
      orderedEntries[state.index] = [cleanKey, state.values.join(',')];
      continue;
    }

    const existingIndex = singleKeyIndex.get(cleanKey);
    if (existingIndex !== undefined) {
      orderedEntries[existingIndex] = [cleanKey, value];
    } else {
      singleKeyIndex.set(cleanKey, orderedEntries.length);
      orderedEntries.push([cleanKey, value]);
    }
  }

  const sanitized = new URLSearchParams();
  for (const [key, value] of orderedEntries) {
    if (csvListKeys.has(key) && value === '') {
      continue;
    }
    sanitized.append(key, value);
  }
  return sanitized;
}

export function buildCleanSearchString(
  search: string,
  options?: { csvListKeys?: ReadonlySet<string> },
): string {
  if (!search) {
    return '';
  }
  const clean = sanitizeSearchParams(search, options).toString();
  return clean ? `?${clean}` : '';
}

export function clampSessionCount(
  count: number,
  fallback = 10,
): number {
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

  return filtered;
}

export function buildLoadoutsFilterUrl(
  currentSearch: string,
  pathname: string,
  key: 'mode' | 'minimum' | 'sortBy',
  val: string,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
): string {
  const params = pickAllowedLoadoutParams(currentSearch, defaultMinimumGames);

  if (key === 'mode') {
    const mode = parseGameMode(val);
    if (mode !== 'allGameModes') {
      params.set('mode', mode);
    } else {
      params.delete('mode');
    }
  } else if (key === 'minimum') {
    const minimum = parseMinimumGames(val, defaultMinimumGames);
    if (minimum !== defaultMinimumGames) {
      params.set('minimum', minimum.toString());
    } else {
      params.delete('minimum');
    }
  } else if (key === 'sortBy') {
    const sortBy = parseSortBy(val);
    if (sortBy !== 'created_at') {
      params.set('sortBy', sortBy);
    } else {
      params.delete('sortBy');
    }
  }

  params.delete('page');

  const query = params.toString();
  return query ? `?${query}` : pathname;
}

export function buildLoadoutsPageUrl(
  currentSearch: string,
  pathname: string,
  newPage: number,
  defaultMinimumGames: LoadoutMinimumGamesOption = 5,
): string {
  const params = pickAllowedLoadoutParams(currentSearch, defaultMinimumGames);
  if (newPage > 1) {
    params.set('page', newPage.toString());
  } else {
    params.delete('page');
  }

  const query = params.toString();
  return query ? `?${query}` : pathname;
}
