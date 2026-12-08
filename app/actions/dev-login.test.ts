import { RouterContextProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { action, loader } from './dev-login';

const { getCachedUser, createFixtureAuth, setAuth } = vi.hoisted(() => ({
  getCachedUser: vi.fn(),
  createFixtureAuth: vi.fn(),
  setAuth: vi.fn(),
}));

vi.mock('~/.server/auth', () => ({
  getCachedUser,
  setAuth,
  createFixtureAuth,
}));
vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn() }),
}));

const loginUrl = 'https://preview.example/action/dev-login';

function routeArgs(request: Request) {
  return {
    request,
    url: new URL(request.url),
    pattern: '/action/dev-login',
    params: {},
    context: new RouterContextProvider(),
  };
}

describe('dev login', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv(
      'PREVIEW_IAP_AUDIENCE',
      '/projects/123/locations/us-central1/services/onetrickui-ot-76',
    );
    vi.stubEnv('PREVIEW_IAP_REVIEWER_EMAIL', 'reviewer@example.com');
    vi.stubEnv('DEV_USER_ID', 'preview-guardian');
    vi.stubEnv('PREVIEW_SESSION_SECRET', 'session-signing-secret');
    vi.stubEnv('PREVIEW_BRANCH', 'ot-76');
    vi.stubEnv('K_SERVICE', 'onetrickui-ot-76');
    vi.stubEnv('API_URL', 'https://onetrick-sandbox-abc-uc.a.run.app');
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sandbox');
    createFixtureAuth.mockImplementation((id, membershipId) => ({
      id,
      membershipId,
    }));
    setAuth.mockImplementation(
      (_request, auth) =>
        new Response(null, {
          status: 302,
          headers: {
            Location: `/profile/${auth.id}`,
            'Set-Cookie': '__auth_session=example',
          },
        }),
    );
  });

  afterEach(() => vi.unstubAllEnvs());

  it('keeps the old endpoint disabled for production and IAP previews', async () => {
    const headers = { 'x-goog-iap-jwt-assertion': 'assertion' };
    const get = await loader(routeArgs(new Request(loginUrl, { headers })));
    const post = await action(
      routeArgs(new Request(loginUrl, { method: 'POST', headers })),
    );
    expect(get.status).toBe(404);
    expect(post.status).toBe(404);
    expect(getCachedUser).not.toHaveBeenCalled();
    expect(setAuth).not.toHaveBeenCalled();
  });

  it.each(['development', 'test'] as const)(
    'keeps fixture sign-in available in %s',
    async (env) => {
      vi.stubEnv('NODE_ENV', env);
      getCachedUser.mockRejectedValue(new Error('Unavailable'));
      const response = await loader(
        routeArgs(new Request(`${loginUrl}?userId=guardian`)),
      );
      expect(response.headers.get('Location')).toBe('/profile/guardian');
    },
  );
});
