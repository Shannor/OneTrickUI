import { describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { cacheControlMiddleware } from '~/.server/cache-control';
import { cloudRunAuthMiddleware } from '~/.server/cloud-run-auth';
import { evlogMiddleware } from '~/.server/logger';
import { prefetchGuardMiddleware } from '~/.server/prefetch-guard';
import { queryGuardMiddleware } from '~/.server/query-guard';
import { getUser } from '~/api';

import type { Route } from './+types/root';
import { loader, middleware } from './root';

vi.hoisted(() => {
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }
});

vi.mock('~/.server/sessions', () => ({
  themeSessionResolver: vi.fn(async () => ({
    getTheme: () => 'dark',
  })),
}));

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
  getCachedUser: vi.fn((_req: Request, userId: string) =>
    getUser({ path: { userId } }),
  ),
}));

vi.mock('~/api', () => ({
  getUser: vi.fn(),
}));

describe('root loader', () => {
  it('returns user as null when signed out', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = new Request('http://d2onetrick.com/');
    const result = await loader({
      request,
      params: {},
      context: {},
    } as unknown as Route.LoaderArgs);

    expect(result).toMatchObject({
      theme: 'dark',
      user: null,
      ENV: { FIRESTORE_DATABASE_ID: '(default)' },
    });
  });

  it('exposes only public preview configuration', async () => {
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sbx-ot-76');
    vi.stubEnv('PREVIEW_BRANCH', 'ot-76');
    vi.stubEnv('PREVIEW_BRANCH_REF', ' feat/ot-76-preview-runtime ');
    vi.stubEnv('PREVIEW_API_TARGET', 'onetrick-ot-76');
    vi.stubEnv('PREVIEW_SESSION_SECRET', 'example-secret');
    vi.stubEnv('PREVIEW_FIREBASE_PROJECT_ID', 'isolated-preview');
    vi.stubEnv('PREVIEW_FIREBASE_API_KEY', 'public-web-key');
    vi.stubEnv('PREVIEW_FIREBASE_APP_ID', '1:123:web:abc');
    try {
      const result = await loader({
        request: new Request('https://d2onetrick.com/'),
        params: {},
        context: {},
      } as unknown as Route.LoaderArgs);
      expect(result.ENV).toEqual({
        FIRESTORE_DATABASE_ID: 'sbx-ot-76',
        PREVIEW_BRANCH: 'ot-76',
        PREVIEW_BRANCH_REF: 'feat/ot-76-preview-runtime',
        PREVIEW_API_TARGET: 'onetrick-ot-76',
        PREVIEW_FIREBASE_CONFIG: {
          projectId: 'isolated-preview',
          apiKey: 'public-web-key',
          appId: '1:123:web:abc',
        },
      });
      expect(JSON.stringify(result)).not.toContain('example-secret');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('returns user with profile data when signed in and getUser succeeds', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-123',
      membershipId: 'mem-456',
      primaryMembershipId: 'prim-789',
      accessToken: 'token',
      tokenType: 'Bearer',
      expiresIn: 3600,
      refreshToken: 'refresh',
      refreshExpiresIn: 7200,
      timestamp: new Date(),
    });

    vi.mocked(getUser).mockResolvedValueOnce({
      data: {
        id: 'user-123',
        displayName: 'Guardian#1234',
        uniqueName: 'Guardian#1234',
        membershipId: 'mem-456',
        characters: [],
      },
      error: undefined,
      response: { status: 200 } as Response,
    } as never);

    const request = new Request('http://d2onetrick.com/');
    const result = await loader({
      request,
      params: {},
      context: {},
    } as unknown as Route.LoaderArgs);

    expect(result).toMatchObject({
      theme: 'dark',
      user: {
        id: 'user-123',
        membershipId: 'mem-456',
        primaryMembershipId: 'prim-789',
        name: 'Guardian#1234',
        displayName: 'Guardian#1234',
        uniqueName: 'Guardian#1234',
        characters: [],
      },
    });
  });

  it('falls back to auth session user if getUser fails or throws', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-123',
      membershipId: 'mem-456',
      primaryMembershipId: 'prim-789',
      accessToken: 'token',
      tokenType: 'Bearer',
      expiresIn: 3600,
      refreshToken: 'refresh',
      refreshExpiresIn: 7200,
      timestamp: new Date(),
    });

    vi.mocked(getUser).mockRejectedValueOnce(new Error('Network error'));

    const request = new Request('http://d2onetrick.com/');
    const result = await loader({
      request,
      params: {},
      context: {},
    } as unknown as Route.LoaderArgs);

    expect(result).toMatchObject({
      theme: 'dark',
      user: {
        id: 'user-123',
        membershipId: 'mem-456',
        primaryMembershipId: 'prim-789',
      },
    });
  });

  it('returns user as null safely if getAuth throws an exception (malformed session)', async () => {
    vi.mocked(getAuth).mockRejectedValueOnce(
      new Error('Corrupted cookie session'),
    );

    const request = new Request('http://d2onetrick.com/');
    const result = await loader({
      request,
      params: {},
      context: {},
    } as unknown as Route.LoaderArgs);

    expect(result).toMatchObject({
      theme: 'dark',
      user: null,
    });
  });
});

describe('root middleware', () => {
  it('runs prefetchGuardMiddleware, queryGuardMiddleware, and cacheControlMiddleware ahead of evlogMiddleware', () => {
    expect(middleware).toEqual([
      prefetchGuardMiddleware,
      queryGuardMiddleware,
      cacheControlMiddleware,
      cloudRunAuthMiddleware,
      evlogMiddleware,
    ]);
  });
});
