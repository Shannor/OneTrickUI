import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { action as switchPreviewUser } from '~/actions/switch-preview-user';
import type { AuthResponse } from '~/api';

import {
  DEV_ACCESS_TOKEN,
  DEV_REFRESH_TOKEN,
  getAuth,
  logout,
  refreshHeaders,
  setAuth,
  signInToPreview,
} from './auth';
import { getPreviewConfig } from './preview-config';

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock('~/api', () => ({ getUser }));
vi.mock('./preview-iap', () => ({
  getPreviewSubject: (request: Request) =>
    Promise.resolve(
      request.headers.get('x-test-verified-subject') ?? undefined,
    ),
}));

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn(), audit: vi.fn() }),
}));

const origin = 'https://onetrickui-ot-76-abc-uc.a.run.app';
const verified = { 'x-test-verified-subject': 'google-account' };

const fixtureAuth: AuthResponse = {
  id: 'guardian',
  membershipId: 'member',
  primaryMembershipId: 'member',
  accessToken: DEV_ACCESS_TOKEN,
  refreshToken: DEV_REFRESH_TOKEN,
  tokenType: 'Bearer',
  timestamp: new Date(),
  expiresIn: 3600,
  refreshExpiresIn: 3600,
};

describe('preview session isolation', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PREVIEW_BRANCH', 'ot-76');
    vi.stubEnv('K_SERVICE', 'onetrickui-ot-76');
    vi.clearAllMocks();
    vi.stubEnv(
      'PREVIEW_IAP_AUDIENCE',
      '/projects/123/locations/us-central1/services/onetrickui-ot-76',
    );
    vi.stubEnv('PREVIEW_IAP_REVIEWER_EMAIL', 'reviewer@example.com');
    vi.stubEnv('DEV_USER_ID', 'guardian');
    vi.stubEnv('PREVIEW_SESSION_SECRET', 'preview-signing-secret');
    vi.stubEnv('API_URL', 'https://onetrick-ot-76-abc-uc.a.run.app');
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sbx-ot-76');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('accepts the preview session without reissuing its cookie and clears it on logout', async () => {
    const signIn = await setAuth(
      new Request(origin, { headers: verified }),
      fixtureAuth,
    );
    const setCookie = signIn.headers.get('Set-Cookie')!;
    expect(setCookie).toMatch(/^__Host-preview_auth_session=/);
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('HttpOnly');

    const request = new Request(origin, {
      headers: { ...verified, Cookie: setCookie.split(';')[0] },
    });
    const auth = await getAuth(request);
    expect(auth).toMatchObject({ id: 'guardian' });
    expect(
      (await refreshHeaders(request, auth!)).headers['Set-Cookie'],
    ).toBeUndefined();
    const cleared = (await logout(request)).headers.get('Set-Cookie');
    expect(cleared).toMatch(/^__Host-preview_auth_session=;/);
    expect(cleared).toContain('Expires=');
  });

  it('rejects the same preview cookie on other origins, differently configured branches, and production', async () => {
    const signIn = await setAuth(
      new Request(origin, { headers: verified }),
      fixtureAuth,
    );
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const headers = { ...verified, Cookie: cookie };

    expect(
      await getAuth(
        new Request('https://another-preview.run.app', { headers }),
      ),
    ).toBeUndefined();

    vi.stubEnv('PREVIEW_BRANCH', 'ot-81');
    vi.stubEnv('K_SERVICE', 'onetrickui-ot-81');
    vi.stubEnv(
      'PREVIEW_IAP_AUDIENCE',
      '/projects/123/locations/us-central1/services/onetrickui-ot-81',
    );
    vi.stubEnv('API_URL', 'https://onetrick-ot-81-abc-uc.a.run.app');
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sbx-ot-81');
    expect(await getAuth(new Request(origin, { headers }))).toBeUndefined();

    vi.stubEnv('PREVIEW_IAP_AUDIENCE', undefined);
    expect(
      await getAuth(new Request('https://d2onetrick.com', { headers })),
    ).toBeUndefined();
  });

  it('rejects replay of a preview session without the issuing IAP subject', async () => {
    const signIn = await setAuth(
      new Request(origin, { headers: verified }),
      fixtureAuth,
    );
    const Cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    for (const headers of [
      { Cookie },
      { Cookie, 'x-test-verified-subject': 'other-account' },
    ]) {
      expect(await getAuth(new Request(origin, { headers }))).toBeUndefined();
    }
  });

  it('signs the reviewer into only the configured fixture and ignores user overrides', async () => {
    getUser.mockResolvedValue({
      data: { id: 'guardian', membershipId: 'member' },
    });
    const response = await signInToPreview(
      new Request(`${origin}/login?userId=someone-else`, { headers: verified }),
      getPreviewConfig()!,
    );
    expect(getUser).toHaveBeenCalledWith({
      path: { userId: 'guardian' },
      baseUrl: 'https://onetrick-ot-76-abc-uc.a.run.app',
      redirect: 'error',
    });
    expect(response.headers.get('Location')).toBe('/profile/guardian');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('switches fixture accounts and keeps the cookie bound to the IAP subject', async () => {
    const signIn = await setAuth(
      new Request(origin, { headers: verified }),
      fixtureAuth,
    );
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const post = (userId: string, headers: Record<string, string>) =>
      new Request(`${origin}/action/switch-preview-user`, {
        method: 'POST',
        headers: { Origin: origin, ...headers },
        body: new URLSearchParams({ userId }),
      });

    getUser.mockImplementation(({ path }) =>
      Promise.resolve({
        data: { id: path.userId, membershipId: 'fixture-member' },
      }),
    );
    let switchedCookie = cookie;
    for (const id of [
      'preview-veteran',
      'preview-regular',
      'preview-smoke-user',
    ]) {
      const result = await switchPreviewUser({
        request: post(id, { ...verified, Cookie: switchedCookie }),
      });
      expect(result).toBeInstanceOf(Response);
      const response = result as Response;
      expect(response.status).toBe(303);
      expect(response.headers.get('Location')).toBe(`/profile/${id}`);
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      switchedCookie = response.headers.get('Set-Cookie')!.split(';')[0];
      expect(
        await getAuth(
          new Request(origin, {
            headers: { ...verified, Cookie: switchedCookie },
          }),
        ),
      ).toMatchObject({ id });
    }
    expect(
      await getAuth(
        new Request(origin, {
          headers: {
            Cookie: switchedCookie,
            'x-test-verified-subject': 'other-account',
          },
        }),
      ),
    ).toBeUndefined();
  });

  it('rejects cross-origin, unauthenticated, and non-fixture switches', async () => {
    const signIn = await setAuth(
      new Request(origin, { headers: verified }),
      fixtureAuth,
    );
    const Cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const post = (userId: string, headers: Record<string, string>) =>
      new Request(origin, {
        method: 'POST',
        headers,
        body: new URLSearchParams({ userId }),
      });

    for (const headers of [
      { ...verified, Cookie, Origin: 'https://another.example' },
      { ...verified, Origin: origin },
      { Cookie, Origin: origin },
    ]) {
      await expect(
        switchPreviewUser({ request: post('preview-regular', headers) }),
      ).rejects.toMatchObject({ status: 403 });
    }
    const signedIn = { ...verified, Cookie, Origin: origin };
    expect(
      await switchPreviewUser({ request: post('production-user', signedIn) }),
    ).toMatchObject({ init: { status: 400 } });
    expect(getUser).not.toHaveBeenCalled();

    getUser.mockResolvedValue({ data: undefined });
    expect(
      await switchPreviewUser({ request: post('preview-regular', signedIn) }),
    ).toMatchObject({ init: { status: 503 } });

    vi.stubEnv('PREVIEW_IAP_AUDIENCE', undefined);
    await expect(
      switchPreviewUser({ request: post('preview-regular', signedIn) }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('fails closed for an unverified reviewer or unavailable fixture', async () => {
    const preview = getPreviewConfig()!;
    await expect(
      signInToPreview(new Request(origin), preview),
    ).rejects.toMatchObject({ status: 403 });
    expect(getUser).not.toHaveBeenCalled();

    getUser.mockResolvedValue({
      data: { id: 'different-user', membershipId: 'member' },
    });
    await expect(
      signInToPreview(new Request(origin, { headers: verified }), preview),
    ).rejects.toMatchObject({ status: 503 });
  });

  it('accepts existing local fixture sessions locally and rejects them in production', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const signIn = await setAuth(new Request('http://localhost'), fixtureAuth);
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const headers = { Cookie: cookie };
    expect(
      await getAuth(new Request('http://localhost', { headers })),
    ).toMatchObject({
      id: 'guardian',
    });

    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PREVIEW_IAP_AUDIENCE', undefined);
    expect(
      await getAuth(new Request('https://d2onetrick.com', { headers })),
    ).toBeUndefined();
  });

  it('keeps existing production sessions working with preview login disabled', async () => {
    vi.stubEnv('PREVIEW_IAP_AUDIENCE', undefined);
    const standardAuth = {
      ...fixtureAuth,
      accessToken: 'bungie-access-token',
      refreshToken: 'bungie-refresh-token',
    };
    const signIn = await setAuth(
      new Request('https://d2onetrick.com'),
      standardAuth,
    );
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    expect(cookie).toMatch(/^__auth_session=/);
    expect(
      await getAuth(
        new Request('https://d2onetrick.com', {
          headers: { Cookie: cookie },
        }),
      ),
    ).toMatchObject({ id: 'guardian' });
  });
});
