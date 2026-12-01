export const QUERY_CANONICAL_REDIRECT_STATUS = 301;

export const QUERY_CANONICAL_REDIRECT_HEADERS = Object.freeze({
  'Cache-Control': 'public, max-age=3600, s-maxage=86400',
});

const LEADING_AMP_ENTITY_RE = /^(?:amp;)+/i;
const CSV_LIST_QUERY_KEYS = new Set(['teammate', 'excludeTeammate']);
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

export function canonicalizeQueryUrl(input) {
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

  const params = new URLSearchParams(rawSearch);
  let needsRedirect = hasEmptyQuerySegments(rawSearch);

  const orderedEntries = [];
  const singleKeyIndex = new Map();
  const csvKeyState = new Map();

  for (const [rawKey, value] of params.entries()) {
    const cleanKey = stripLeadingAmpPrefix(rawKey);
    if (cleanKey !== rawKey) {
      needsRedirect = true;
    }
    if (!cleanKey) {
      needsRedirect = true;
      continue;
    }

    if (CSV_LIST_QUERY_KEYS.has(cleanKey)) {
      let state = csvKeyState.get(cleanKey);
      if (state) {
        needsRedirect = true;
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
        if (!item) {
          needsRedirect = true;
          continue;
        }
        if (state.seen.has(item)) {
          needsRedirect = true;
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
      needsRedirect = true;
      orderedEntries[existingIndex] = [cleanKey, value];
    } else {
      singleKeyIndex.set(cleanKey, orderedEntries.length);
      orderedEntries.push([cleanKey, value]);
    }
  }

  if (!needsRedirect) {
    return null;
  }

  const canonicalParams = new URLSearchParams();
  for (const [key, value] of orderedEntries) {
    if (CSV_LIST_QUERY_KEYS.has(key) && value === '') {
      continue;
    }
    canonicalParams.append(key, value);
  }
  const canonicalQuery = canonicalParams.toString();
  const redirectTo = canonicalQuery ? `${pathname}?${canonicalQuery}` : pathname;

  return { redirectTo };
}

export function createQueryGuardMiddleware() {
  return function queryGuardMiddleware(req, res, next) {
    const result = canonicalizeQueryUrl(req);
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
