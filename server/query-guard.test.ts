import { describe, expect, it, vi } from 'vitest';

import {
  QUERY_CANONICAL_REDIRECT_HEADERS,
  QUERY_CANONICAL_REDIRECT_STATUS,
  canonicalizeQueryUrl,
  createQueryGuardMiddleware,
  stripLeadingAmpPrefix,
} from './query-guard.mjs';

describe('stripLeadingAmpPrefix', () => {
  it('strips single and repeated amp; prefixes case-insensitively', () => {
    expect(stripLeadingAmpPrefix('amp;page')).toBe('page');
    expect(stripLeadingAmpPrefix('AMP;amp;page')).toBe('page');
    expect(stripLeadingAmpPrefix('amp;amp;amp;minimum')).toBe('minimum');
    expect(stripLeadingAmpPrefix('amp;')).toBe('');
    expect(stripLeadingAmpPrefix('page')).toBe('page');
  });
});

describe('canonicalizeQueryUrl', () => {
  it('returns null for clean URLs without malformed or duplicate params', () => {
    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&page=2',
        ),
      ),
    ).toBeNull();

    expect(
      canonicalizeQueryUrl(
        new Request('https://d2onetrick.com/profile/u1/c/c1/loadouts'),
      ),
    ).toBeNull();

    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/sessions/s1?teammate=u1,u2&excludeTeammate=u3',
        ),
      ),
    ).toBeNull();

    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/sessions/s1?teammate=u1%2Cu2&excludeTeammate=u3',
        ),
      ),
    ).toBeNull();
  });

  it('canonicalizes recursive &amp; spider-trap URLs into clean query strings', () => {
    const result = canonicalizeQueryUrl(
      new Request(
        'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&amp;amp%3Bamp%3Bpage=2&amp;page=2',
      ),
    );

    expect(result).toEqual({
      redirectTo: '/profile/u1/c/c1/loadouts?minimum=1&page=2',
    });
  });

  it('strips dangling &amp; tokens and empty segments', () => {
    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&amp;',
        ),
      ),
    ).toEqual({
      redirectTo: '/profile/u1/c/c1/loadouts?minimum=1',
    });

    expect(
      canonicalizeQueryUrl(
        new Request('https://d2onetrick.com/sessions?amp;amp;'),
      ),
    ).toEqual({
      redirectTo: '/sessions',
    });

    expect(
      canonicalizeQueryUrl(
        new Request('https://d2onetrick.com/sessions?status=complete&&page=2'),
      ),
    ).toEqual({
      redirectTo: '/sessions?status=complete&page=2',
    });
  });

  it('deduplicates repeated single-value keys and collapses repeated CSV list keys into comma-separated values', () => {
    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&page=2&page=3',
        ),
      ),
    ).toEqual({
      redirectTo: '/profile/u1/c/c1/loadouts?minimum=1&page=3',
    });

    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/sessions/s1?teammate=u1&amp;teammate=u2&teammate=u1',
        ),
      ),
    ).toEqual({
      redirectTo: '/profile/u1/c/c1/sessions/s1?teammate=u1%2Cu2',
    });

    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/profile/u1/c/c1/sessions/s1?teammate=u1,,u2,u1&excludeTeammate=,,',
        ),
      ),
    ).toEqual({
      redirectTo: '/profile/u1/c/c1/sessions/s1?teammate=u1%2Cu2',
    });
  });

  it('skips non-GET/HEAD requests, /oauth, and /action/ routes', () => {
    expect(
      canonicalizeQueryUrl(
        new Request('https://d2onetrick.com/sessions?amp;page=2', {
          method: 'POST',
        }),
      ),
    ).toBeNull();

    expect(
      canonicalizeQueryUrl(
        new Request('https://d2onetrick.com/oauth?code=abc&amp;state=xyz'),
      ),
    ).toBeNull();

    expect(
      canonicalizeQueryUrl(
        new Request(
          'https://d2onetrick.com/action/dev-login?userId=1&amp;redirectTo=/',
        ),
      ),
    ).toBeNull();
  });

  it('prevents protocol-relative open redirects when path has multiple leading slashes', () => {
    expect(
      canonicalizeQueryUrl({
        method: 'GET',
        originalUrl: '//evil.example/loadouts?amp;page=2',
      }),
    ).toEqual({
      redirectTo: '/evil.example/loadouts?page=2',
    });
  });

  it('supports HEAD requests and Express req objects', () => {
    expect(
      canonicalizeQueryUrl({
        method: 'HEAD',
        originalUrl: '/profile/u1/c/c1/loadouts?minimum=1&amp;page=2',
      }),
    ).toEqual({
      redirectTo: '/profile/u1/c/c1/loadouts?minimum=1&page=2',
    });
  });
});

describe('createQueryGuardMiddleware', () => {
  it('responds with 301 and Location header for malformed query strings without calling next', () => {
    const middleware = createQueryGuardMiddleware();
    const headers: Record<string, string> = {};
    const end = vi.fn();
    const status = vi.fn(() => ({ end }));
    const next = vi.fn();

    middleware(
      {
        method: 'GET',
        originalUrl:
          '/profile/u1/c/c1/loadouts?minimum=1&amp;amp%3Bpage=2&amp;page=2',
      },
      {
        setHeader(name, value) {
          headers[name] = value;
        },
        status,
      },
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(QUERY_CANONICAL_REDIRECT_STATUS);
    expect(end).toHaveBeenCalledTimes(1);
    expect(headers).toEqual({
      Location: '/profile/u1/c/c1/loadouts?minimum=1&page=2',
      ...QUERY_CANONICAL_REDIRECT_HEADERS,
    });
  });

  it('calls next for clean requests and Single-Fetch .data requests', () => {
    const middleware = createQueryGuardMiddleware();
    const status = vi.fn();
    const next = vi.fn();

    middleware(
      {
        method: 'GET',
        originalUrl: '/profile/u1/c/c1/loadouts?minimum=1&page=2',
      },
      {
        setHeader: vi.fn(),
        status,
      },
      next,
    );

    middleware(
      {
        method: 'GET',
        originalUrl:
          '/profile/u1/c/c1/loadouts.data?minimum=0&amp;page=2&_routes=routes/loadouts',
      },
      {
        setHeader: vi.fn(),
        status,
      },
      next,
    );

    middleware(
      {
        method: 'GET',
        originalUrl: '/_.data?amp;page=2&_routes=routes/landing',
      },
      {
        setHeader: vi.fn(),
        status,
      },
      next,
    );

    expect(next).toHaveBeenCalledTimes(3);
    expect(status).not.toHaveBeenCalled();
  });
});
