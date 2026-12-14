import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AuthResponse, getUser, refreshToken } from '~/api';

import {
  DEV_ACCESS_TOKEN,
  DEV_REFRESH_TOKEN,
  getAuth,
  getCachedUser,
  redirectBack,
  setAuth,
} from './auth';

vi.mock('~/api', () => ({
  getUser: vi.fn(),
  refreshToken: vi.fn(),
}));

const standardAuth: AuthResponse = {
  id: 'u1',
  accessToken: 'bungie-access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'bungie-refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-1',
  timestamp: new Date('2026-12-01T12:00:00Z'),
};

async function createSessionCookie(
  auth: AuthResponse,
  origin = 'https://d2onetrick.com',
) {
  const response = await setAuth(new Request(origin), auth);
  return response.headers.get('Set-Cookie')!.split(';')[0];
}

describe('redirectBack', () => {
  it('redirects to fallback when Referer header is missing', () => {
    const request = new Request('http://localhost:5173/action/test', {
      method: 'POST',
    });

    const response = redirectBack(request, { fallback: '/fallback-path' });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/fallback-path');
  });

  it('redirects to referer path when Referer header is present and same origin', () => {
    const request = new Request('http://localhost:5173/action/test', {
      method: 'POST',
      headers: {
        Referer: 'http://localhost:5173/profile/123/c/456/sessions?page=2',
      },
    });

    const response = redirectBack(request, { fallback: '/' });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/123/c/456/sessions?page=2',
    );
  });

  it('redirects to fallback when Referer has a different origin', () => {
    const request = new Request('http://localhost:5173/action/test', {
      method: 'POST',
      headers: {
        Referer: 'https://evil.com/phishing',
      },
    });

    const response = redirectBack(request, { fallback: '/safe-fallback' });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/safe-fallback');
  });

  it('passes additional response options like custom headers', () => {
    const request = new Request('http://localhost:5173/action/test', {
      method: 'POST',
      headers: {
        Referer: 'http://localhost:5173/profile/123',
      },
    });

    const response = redirectBack(request, {
      fallback: '/',
      response: {
        headers: {
          'Set-Cookie': 'test=value',
        },
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/profile/123');
    expect(response.headers.get('Set-Cookie')).toBe('test=value');
  });

  it('redirects to referer path behind a reverse proxy where schemes differ but host matches', () => {
    const request = new Request('http://d2onetrick.com/action/end-session', {
      method: 'POST',
      headers: {
        Referer: 'https://d2onetrick.com/profile/123/c/456/sessions/789',
      },
    });

    const response = redirectBack(request, { fallback: '/' });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/123/c/456/sessions/789',
    );
  });
});

describe('getCachedUser', () => {
  it('deduplicates concurrent getUser calls for the same Request and userId', async () => {
    vi.mocked(getUser).mockResolvedValue({
      data: { id: 'u1', displayName: 'Guardian' },
      error: undefined,
    } as never);

    const request = new Request('https://d2onetrick.com/profile/u1');
    const [res1, res2] = await Promise.all([
      getCachedUser(request, 'u1'),
      getCachedUser(request, 'u1'),
    ]);

    expect(res1).toEqual(res2);
    expect(getUser).toHaveBeenCalledTimes(1);
  });
});

describe('getAuth token refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:30:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('returns the stored auth without calling refreshToken while unexpired', async () => {
    const cookie = await createSessionCookie(standardAuth);
    const request = new Request('https://d2onetrick.com/profile/u1', {
      headers: { Cookie: cookie },
    });

    const auth = await getAuth(request);

    expect(auth).toMatchObject({
      id: 'u1',
      accessToken: 'bungie-access-token',
    });
    expect(refreshToken).not.toHaveBeenCalled();
  });

  it('refreshes an expired standard token and deduplicates concurrent getAuth calls for the same request', async () => {
    const refreshedJwt: AuthResponse = {
      ...standardAuth,
      accessToken: 'fresh-access-token',
      refreshToken: 'fresh-refresh-token',
      timestamp: new Date('2026-12-01T14:00:00Z'),
    };
    vi.mocked(refreshToken).mockResolvedValueOnce({
      data: refreshedJwt,
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof refreshToken>>);

    const cookie = await createSessionCookie(standardAuth);
    vi.setSystemTime(new Date('2026-12-01T13:00:00Z'));

    const request = new Request('https://d2onetrick.com/profile/u1', {
      headers: { Cookie: cookie },
    });

    const [first, second] = await Promise.all([
      getAuth(request),
      getAuth(request),
    ]);

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(refreshToken).toHaveBeenCalledWith({
      body: { code: 'bungie-refresh-token' },
    });
    expect(first).toEqual(refreshedJwt);
    expect(second).toEqual(refreshedJwt);
  });

  it('returns undefined when refreshing an expired token fails with an API error', async () => {
    vi.mocked(refreshToken).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'invalid_grant' },
      response: new Response(null, { status: 401 }),
    } as Awaited<ReturnType<typeof refreshToken>>);

    const cookie = await createSessionCookie(standardAuth);
    vi.setSystemTime(new Date('2026-12-01T14:00:00Z'));

    const auth = await getAuth(
      new Request('https://d2onetrick.com/profile/u1', {
        headers: { Cookie: cookie },
      }),
    );

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(auth).toBeUndefined();
  });

  it('returns undefined when refreshToken throws a network error', async () => {
    vi.mocked(refreshToken).mockRejectedValueOnce(new Error('network down'));

    const cookie = await createSessionCookie(standardAuth);
    vi.setSystemTime(new Date('2026-12-01T14:00:00Z'));

    const auth = await getAuth(
      new Request('https://d2onetrick.com/profile/u1', {
        headers: { Cookie: cookie },
      }),
    );

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(auth).toBeUndefined();
  });

  it('returns undefined without calling refreshToken when a synthetic dev token is expired', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const expiredSynthetic: AuthResponse = {
      ...standardAuth,
      accessToken: DEV_ACCESS_TOKEN,
      refreshToken: DEV_REFRESH_TOKEN,
    };

    const cookie = await createSessionCookie(
      expiredSynthetic,
      'http://localhost:5173',
    );
    vi.setSystemTime(new Date('2026-12-01T14:00:00Z'));

    const auth = await getAuth(
      new Request('http://localhost:5173/profile/u1', {
        headers: { Cookie: cookie },
      }),
    );

    expect(auth).toBeUndefined();
    expect(refreshToken).not.toHaveBeenCalled();
  });
});
