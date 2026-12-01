import { describe, expect, it, vi } from 'vitest';

import { queryGuardMiddleware } from './query-guard';

describe('queryGuardMiddleware', () => {
  it('returns 301 redirect with canonical Location before invoking next on malformed &amp; queries', async () => {
    const next = vi.fn(async () => new Response('ok', { status: 200 }));
    const request = new Request(
      'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&amp;amp%3Bpage=2&amp;page=2',
    );

    const response = (await queryGuardMiddleware(
      { request, params: {}, context: {} } as never,
      next,
    )) as Response;

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe(
      '/profile/u1/c/c1/loadouts?minimum=1&page=2',
    );
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    );
  });

  it('calls next for clean query strings including clean Single-Fetch .data requests', async () => {
    const expected = new Response('ok', { status: 200 });
    const next = vi.fn(async () => expected);

    const htmlResponse = await queryGuardMiddleware(
      {
        request: new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=0&page=2',
        ),
        params: {},
        context: {},
      } as never,
      next,
    );

    const dataResponse = await queryGuardMiddleware(
      {
        request: new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts.data?minimum=0&page=2&_routes=routes/loadouts',
        ),
        params: {},
        context: {},
      } as never,
      next,
    );

    expect(next).toHaveBeenCalledTimes(2);
    expect(htmlResponse).toBe(expected);
    expect(dataResponse).toBe(expected);
  });

  it('normalizes Single-Fetch .data and /_.data paths and strips _routes on redirect', async () => {
    const next = vi.fn(async () => new Response('ok', { status: 200 }));

    const routeDataResponse = (await queryGuardMiddleware(
      {
        request: new Request(
          'https://d2onetrick.com/profile/u1/c/c1/loadouts.data?minimum=0&amp;page=2&_routes=routes/loadouts',
        ),
        params: {},
        context: {},
      } as never,
      next,
    )) as Response;

    expect(routeDataResponse.status).toBe(301);
    expect(routeDataResponse.headers.get('Location')).toBe(
      '/profile/u1/c/c1/loadouts?minimum=0&page=2',
    );

    const indexDataResponse = (await queryGuardMiddleware(
      {
        request: new Request(
          'https://d2onetrick.com/_.data?amp;page=2&_routes=routes/landing',
        ),
        params: {},
        context: {},
      } as never,
      next,
    )) as Response;

    expect(indexDataResponse.status).toBe(301);
    expect(indexDataResponse.headers.get('Location')).toBe('/?page=2');

    const emptyIndexDataResponse = (await queryGuardMiddleware(
      {
        request: new Request(
          'https://d2onetrick.com/_.data?amp;&_routes=routes/landing',
        ),
        params: {},
        context: {},
      } as never,
      next,
    )) as Response;

    expect(emptyIndexDataResponse.status).toBe(301);
    expect(emptyIndexDataResponse.headers.get('Location')).toBe('/');
    expect(next).not.toHaveBeenCalled();
  });
});
