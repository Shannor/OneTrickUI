export const QUERY_CANONICAL_REDIRECT_STATUS = 301;

export const QUERY_CANONICAL_REDIRECT_HEADERS = Object.freeze({
  'Cache-Control': 'public, max-age=3600, s-maxage=86400',
});

export const DEFAULT_CSV_LIST_KEYS = new Set(['teammate', 'excludeTeammate']);

const LEADING_AMP_ENTITY_RE = /^(?:amp;)+/i;
const SKIPPED_PATH_PREFIXES = ['/oauth', '/action/'];

function normalizeSafePathname(pathname) {
  if (!pathname || !pathname.startsWith('/')) {
    return '/';
  }
  return pathname.replace(/^\/{2,}/, '/');
}

function shouldSkipPath(pathname) {
  return SKIPPED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
}

export function isSingleFetchDataPath(pathname) {
  return pathname === '/_.data' || pathname.endsWith('.data');
}

export function normalizeSingleFetchPathname(pathname) {
  if (pathname === '/_.data') {
    return '/';
  }
  if (pathname.endsWith('.data')) {
    return pathname.slice(0, -'.data'.length) || '/';
  }
  return pathname;
}

function extractRequestUrlParts(input) {
  if (typeof Request !== 'undefined' && input instanceof Request) {
    return {
      method: input.method,
      rawUrl: input.url,
    };
  }

  return {
    method: input?.method ?? 'GET',
    rawUrl: input?.originalUrl ?? input?.url ?? '/',
  };
}

function splitPathAndRawSearch(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return { pathname: '/', rawSearch: '' };
  }

  const hashIndex = rawUrl.indexOf('#');
  const withoutHash = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const queryIndex = withoutHash.indexOf('?');

  let pathPart =
    queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex);
  const rawSearch = queryIndex === -1 ? '' : withoutHash.slice(queryIndex + 1);

  if (/^https?:\/\//i.test(pathPart)) {
    try {
      pathPart = new URL(pathPart).pathname;
    } catch {
      pathPart = '/';
    }
  }

  return {
    pathname: normalizeSafePathname(pathPart),
    rawSearch,
  };
}

function hasEmptyQuerySegments(rawSearch) {
  if (!rawSearch) {
    return false;
  }
  return rawSearch.split('&').some((segment) => segment.length === 0);
}

export function stripLeadingAmpPrefix(key) {
  return key.replace(LEADING_AMP_ENTITY_RE, '');
}

function normalizeSearchEntries(source, options = {}) {
  const csvListKeys = options.csvListKeys ?? DEFAULT_CSV_LIST_KEYS;
  const ignoreKeys = options.ignoreKeys ?? null;

  let changed = false;
  const orderedEntries = [];
  const singleKeyIndex = new Map();
  const csvKeyState = new Map();

  for (const [rawKey, value] of source.entries()) {
    const cleanKey = stripLeadingAmpPrefix(rawKey);
    if (cleanKey !== rawKey) {
      changed = true;
    }
    if (!cleanKey) {
      changed = true;
      continue;
    }
    if (ignoreKeys?.has(cleanKey)) {
      continue;
    }

    if (csvListKeys.has(cleanKey)) {
      let state = csvKeyState.get(cleanKey);
      if (state) {
        changed = true;
      } else {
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
          changed = true;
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
      changed = true;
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

  return { sanitized, changed };
}

export function sanitizeSearchParams(input, options) {
  const source =
    typeof input === 'string' ? new URLSearchParams(input) : input;
  return normalizeSearchEntries(source, options).sanitized;
}

const SINGLE_FETCH_INTERNAL_KEYS = new Set(['_routes']);

export function canonicalizeQueryUrl(input, options = {}) {
  const { method, rawUrl } = extractRequestUrlParts(input);

  if (!method) {
    return null;
  }
  const upperMethod = method.toUpperCase();
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return null;
  }

  const { pathname, rawSearch } = splitPathAndRawSearch(rawUrl);
  if (!rawSearch || shouldSkipPath(pathname)) {
    return null;
  }

  const singleFetchData = isSingleFetchDataPath(pathname);
  if (singleFetchData && options.skipSingleFetchData) {
    return null;
  }

  const stripSingleFetch = Boolean(singleFetchData && options.normalizeSingleFetch);
  const effectivePathname = stripSingleFetch
    ? normalizeSingleFetchPathname(pathname)
    : pathname;

  if (stripSingleFetch && shouldSkipPath(effectivePathname)) {
    return null;
  }

  const params = new URLSearchParams(rawSearch);
  const { sanitized, changed } = normalizeSearchEntries(params, {
    ignoreKeys: stripSingleFetch ? SINGLE_FETCH_INTERNAL_KEYS : null,
  });
  const needsRedirect = hasEmptyQuerySegments(rawSearch) || changed;

  if (!needsRedirect) {
    return null;
  }

  const canonicalQuery = sanitized.toString();
  const redirectTo = canonicalQuery
    ? `${effectivePathname}?${canonicalQuery}`
    : effectivePathname;

  return { redirectTo };
}

export function createQueryGuardMiddleware() {
  return function queryGuardMiddleware(req, res, next) {
    const result = canonicalizeQueryUrl(req, { skipSingleFetchData: true });
    if (result) {
      res.setHeader('Location', result.redirectTo);
      for (const [headerName, headerValue] of Object.entries(
        QUERY_CANONICAL_REDIRECT_HEADERS,
      )) {
        res.setHeader(headerName, headerValue);
      }
      res.status(QUERY_CANONICAL_REDIRECT_STATUS).end();
      return;
    }
    next();
  };
}
