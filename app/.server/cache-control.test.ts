import { describe, expect, it } from 'vitest';
import { makeRouteArgs, makeRouterContext } from '~/test/router-helpers';

import {
  PRIVATE_NO_CACHE_CACHE_CONTROL,
  PRIVATE_NO_STORE_CACHE_CONTROL,
  PUBLIC_SSR_CACHE_CONTROL,
  PUBLIC_SSR_CDN_CACHE_CONTROL,
  cacheControlMiddleware,
  extractCookieNames,
  markPublicCacheable,
  optOutPublicCache,
} from './cache-control';

describe('extractCookieNames', () => {
  it('parses cookie names cleanly from Cookie header', () => {
    expect(
      extractCookieNames('_ga=GA1.1.123; __auth_session=abc; foo=bar'),
    ).toEqual(new Set(['_ga', '__auth_session', 'foo']));
    expect(extractCookieNames(null)).toEqual(new Set());
  });
});

describe('cacheControlMiddleware', () => {
  it('sets browser revalidation Cache-Control and public CDN-Cache-Control on unauthenticated 200 responses', async () => {
    const context = makeRouterContext();
    const request = new Request(
      'https://d2onetrick.com/profile/u1/c/c1/loadouts',
      {
        headers: {
          Cookie: '_ga=GA1.1.123456; _ga_EQN0Y59J6B=GS1.1',
        },
      },
    );

    const response = (await cacheControlMiddleware(
      makeRouteArgs({ request, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        return new Response('<html>ok</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      },
    )) as Response;

    expect(response.headers.get('Cache-Control')).toBe(
      PUBLIC_SSR_CACHE_CONTROL,
    );
    expect(response.headers.get('CDN-Cache-Control')).toBe(
      PUBLIC_SSR_CDN_CACHE_CONTROL,
    );
  });

  it.each(['__auth_session', '__Host-preview_auth_session'])(
    'sets private, no-store without CDN-Cache-Control when %s is present',
    async (cookieName) => {
      const context = makeRouterContext();
      const request = new Request(
        'https://d2onetrick.com/profile/u1/c/c1/loadouts',
        {
          headers: { Cookie: `${cookieName}=signed-token` },
        },
      );

      const response = (await cacheControlMiddleware(
        makeRouteArgs({ request, params: {}, context }),
        async () => {
          markPublicCacheable(context);
          return new Response('<html>owner</html>', { status: 200 });
        },
      )) as Response;

      expect(response.headers.get('Cache-Control')).toBe(
        PRIVATE_NO_STORE_CACHE_CONTROL,
      );
      expect(response.headers.get('CDN-Cache-Control')).toBeNull();
    },
  );

  it('sets private, no-store without CDN-Cache-Control when response contains Set-Cookie', async () => {
    const context = makeRouterContext();
    const request = new Request('https://d2onetrick.com/profile/u1');

    const response = (await cacheControlMiddleware(
      makeRouteArgs({ request, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        return new Response('<html>ok</html>', {
          status: 200,
          headers: { 'Set-Cookie': '__auth_session=refreshed; Path=/' },
        });
      },
    )) as Response;

    expect(response.headers.get('Cache-Control')).toBe(
      PRIVATE_NO_STORE_CACHE_CONTROL,
    );
    expect(response.headers.get('CDN-Cache-Control')).toBeNull();
  });

  it('sets private, no-cache without CDN-Cache-Control when guest has personalized theme or preference cookie', async () => {
    const context = makeRouterContext();
    const request = new Request(
      'https://d2onetrick.com/profile/u1/c/c1/loadouts',
      {
        headers: { Cookie: '__remix-themes=dark' },
      },
    );

    const response = (await cacheControlMiddleware(
      makeRouteArgs({ request, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        return new Response('<html>dark</html>', { status: 200 });
      },
    )) as Response;

    expect(response.headers.get('Cache-Control')).toBe(
      PRIVATE_NO_CACHE_CACHE_CONTROL,
    );
    expect(response.headers.get('CDN-Cache-Control')).toBeNull();
  });

  it('does not set public Cache-Control or CDN-Cache-Control when a child route opts out', async () => {
    const context = makeRouterContext();
    const request = new Request(
      'https://d2onetrick.com/profile/u1/c/c1/sessions/active-1',
    );

    const response = (await cacheControlMiddleware(
      makeRouteArgs({ request, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        optOutPublicCache(context);
        return new Response('<html>active</html>', { status: 200 });
      },
    )) as Response;

    expect(response.headers.get('Cache-Control')).toBeNull();
    expect(response.headers.get('CDN-Cache-Control')).toBeNull();
  });

  it('preserves existing Cache-Control header on responses like robots.txt or OG images', async () => {
    const context = makeRouterContext();
    const request = new Request('https://d2onetrick.com/robots.txt');

    const response = (await cacheControlMiddleware(
      makeRouteArgs({ request, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        return new Response('User-agent: *', {
          status: 200,
          headers: { 'Cache-Control': 'public, max-age=3600' },
        });
      },
    )) as Response;

    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
  });

  it('does not set public Cache-Control on non-200 or non-GET/HEAD requests', async () => {
    const context = makeRouterContext();
    const postRequest = new Request('https://d2onetrick.com/profile/u1', {
      method: 'POST',
    });

    const postResponse = (await cacheControlMiddleware(
      makeRouteArgs({ request: postRequest, params: {}, context }),
      async () => {
        markPublicCacheable(context);
        return new Response('ok', { status: 200 });
      },
    )) as Response;
    expect(postResponse.headers.get('Cache-Control')).toBeNull();

    const errorContext = makeRouterContext();
    const errorResponse = (await cacheControlMiddleware(
      makeRouteArgs({
        request: new Request('https://d2onetrick.com/profile/missing'),
        params: {},
        context: errorContext,
      }),
      async () => {
        markPublicCacheable(errorContext);
        return new Response('not found', { status: 404 });
      },
    )) as Response;
    expect(errorResponse.headers.get('Cache-Control')).toBeNull();
  });

  it('safely no-ops markPublicCacheable and optOutPublicCache with plain mock contexts', () => {
    expect(() => markPublicCacheable(undefined)).not.toThrow();
    expect(() => markPublicCacheable({})).not.toThrow();
    expect(() => markPublicCacheable(new Map())).not.toThrow();
    expect(() => optOutPublicCache(new Map())).not.toThrow();
  });
});
