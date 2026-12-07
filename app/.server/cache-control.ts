import { createContext } from 'react-router';

import type { Route } from '../+types/root';

export const PUBLIC_SSR_CACHE_CONTROL = 'public, max-age=0, must-revalidate';
export const PUBLIC_SSR_CDN_CACHE_CONTROL =
  'public, max-age=120, stale-while-revalidate=60';
export const PRIVATE_NO_STORE_CACHE_CONTROL = 'private, no-store';
export const PRIVATE_NO_CACHE_CACHE_CONTROL = 'private, no-cache';

const AUTH_COOKIE_NAMES = new Set([
  '__auth_session',
  '__Host-preview_auth_session',
]);
const PERSONALIZED_GUEST_COOKIE_NAMES = new Set([
  '__remix-themes',
  '__preferences_session',
]);

interface CacheControlState {
  publicEligible: boolean;
  optOut: boolean;
}

export const cacheControlContext = createContext<CacheControlState | null>(
  null,
);

function readCacheState(context?: unknown): CacheControlState | null {
  if (
    !context ||
    typeof context !== 'object' ||
    !('get' in context) ||
    typeof (context as { get?: unknown }).get !== 'function'
  ) {
    return null;
  }
  try {
    return (
      context as { get: (key: unknown) => CacheControlState | null }
    ).get(cacheControlContext);
  } catch {
    return null;
  }
}

export function markPublicCacheable(context?: unknown): void {
  const state = readCacheState(context);
  if (state) {
    state.publicEligible = true;
  }
}

export function optOutPublicCache(context?: unknown): void {
  const state = readCacheState(context);
  if (state) {
    state.optOut = true;
  }
}

export function extractCookieNames(cookieHeader: string | null): Set<string> {
  const names = new Set<string>();
  if (!cookieHeader) {
    return names;
  }
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    const rawName = (eqIndex === -1 ? part : part.slice(0, eqIndex)).trim();
    if (rawName) {
      names.add(rawName);
    }
  }
  return names;
}

export function hasNamedCookie(
  cookieHeader: string | null,
  targetNames: ReadonlySet<string>,
): boolean {
  if (!cookieHeader) {
    return false;
  }
  const names = extractCookieNames(cookieHeader);
  for (const target of targetNames) {
    if (names.has(target)) {
      return true;
    }
  }
  return false;
}

export function hasAuthCookie(request: Request): boolean {
  return hasNamedCookie(request.headers.get('Cookie'), AUTH_COOKIE_NAMES);
}

export function hasPersonalizedGuestCookie(request: Request): boolean {
  return hasNamedCookie(
    request.headers.get('Cookie'),
    PERSONALIZED_GUEST_COOKIE_NAMES,
  );
}

export const cacheControlMiddleware: Route.MiddlewareFunction = async (
  { request, context },
  next,
) => {
  const state: CacheControlState = {
    publicEligible: false,
    optOut: false,
  };

  if (
    context &&
    typeof context === 'object' &&
    'set' in context &&
    typeof (context as { set?: unknown }).set === 'function'
  ) {
    (context as { set: (key: unknown, value: CacheControlState) => void }).set(
      cacheControlContext,
      state,
    );
  }

  const response = await next();
  if (!(response instanceof Response)) {
    return response;
  }

  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return response;
  }

  if (response.headers.has('Cache-Control')) {
    return response;
  }

  if (response.headers.has('Set-Cookie') || hasAuthCookie(request)) {
    response.headers.set('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL);
    return response;
  }

  if (response.status !== 200) {
    return response;
  }

  if (!state.publicEligible || state.optOut) {
    return response;
  }

  if (hasPersonalizedGuestCookie(request)) {
    response.headers.set('Cache-Control', PRIVATE_NO_CACHE_CACHE_CONTROL);
    return response;
  }

  response.headers.set('Cache-Control', PUBLIC_SSR_CACHE_CONTROL);
  if (!response.headers.has('CDN-Cache-Control')) {
    response.headers.set('CDN-Cache-Control', PUBLIC_SSR_CDN_CACHE_CONTROL);
  }
  return response;
};
