import { RouterContextProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { action, loader } from './dev-login';

const { getCachedUser, setAuth, audit } = vi.hoisted(() => ({
  getCachedUser: vi.fn(),
  setAuth: vi.fn(),
  audit: vi.fn(),
}));

vi.mock('~/.server/auth', () => ({ getCachedUser, setAuth }));
vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn(), audit }),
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
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', undefined);
    getCachedUser.mockResolvedValue({ data: { membershipId: 'member-1' } });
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

  it('returns 404 in production for GET and POST when preview login is disabled', async () => {
    const get = await loader(
      routeArgs(new Request(`${loginUrl}?token=example`)),
    );
    const post = await action(
      routeArgs(new Request(loginUrl, { method: 'POST' })),
    );
    expect(get.status).toBe(404);
    expect(post.status).toBe(404);
    expect(getCachedUser).not.toHaveBeenCalled();
    expect(setAuth).not.toHaveBeenCalled();
  });

  it.each(['', '?token=wrong', '?token=example!'])(
    'returns 404 when the preview token is missing or invalid (%s)',
    async (query) => {
      vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'example');
      const response = await loader(routeArgs(new Request(loginUrl + query)));
      expect(response.status).toBe(404);
      expect(getCachedUser).not.toHaveBeenCalled();
      expect(setAuth).not.toHaveBeenCalled();
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ outcome: 'denied' }),
      );
    },
  );

  it('signs in to a seeded preview profile with a query token and a local redirect', async () => {
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'example');
    const url = new URL(loginUrl);
    url.search = new URLSearchParams({
      token: 'example',
      userId: 'guardian',
      redirectTo: '/profile/guardian?tab=loadouts',
    }).toString();
    const response = await loader(routeArgs(new Request(url)));
    expect(setAuth).toHaveBeenCalledWith(
      expect.any(Request),
      expect.objectContaining({
        id: 'guardian',
        membershipId: 'member-1',
      }),
    );
    expect(response.headers.get('Location')).toBe(
      '/profile/guardian?tab=loadouts',
    );
    expect(response.headers.get('Set-Cookie')).toBe('__auth_session=example');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'success' }),
    );
  });

  it.each(['/\\outside.example', '/\t/['])(
    'accepts a form token and falls back to the profile for invalid redirects (%j)',
    async (redirectTo) => {
      vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'example');
      const url = new URL(loginUrl);
      url.searchParams.set('redirectTo', redirectTo);
      const response = await action(
        routeArgs(
          new Request(url, {
            method: 'POST',
            body: new URLSearchParams({ userId: 'guardian', token: 'example' }),
          }),
        ),
      );
      expect(response.headers.get('Location')).toBe('/profile/guardian');
    },
  );

  it('requires a seeded profile for a preview session', async () => {
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'example');
    getCachedUser.mockResolvedValue({ data: undefined });
    const response = await loader(
      routeArgs(new Request(`${loginUrl}?token=example&userId=missing`)),
    );
    expect(response.status).toBe(404);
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
