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

  it('calls next for clean query strings', async () => {
    const expected = new Response('ok', { status: 200 });
    const next = vi.fn(async () => expected);
    const request = new Request(
      'https://d2onetrick.com/profile/u1/c/c1/loadouts?minimum=1&page=2',
    );

    const response = await queryGuardMiddleware(
      { request, params: {}, context: {} } as never,
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(response).toBe(expected);
  });
});
