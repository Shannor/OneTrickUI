import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResponse } from '~/api';

import {
  DEV_ACCESS_TOKEN,
  DEV_REFRESH_TOKEN,
  getAuth,
  logout,
  refreshHeaders,
  setAuth,
} from './auth';

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn() }),
}));

const origin = 'https://onetrickui-ot-76-abc-uc.a.run.app';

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
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'login-token');
    vi.stubEnv('PREVIEW_SESSION_SECRET', 'preview-signing-secret');
    vi.stubEnv('API_URL', 'https://onetrick-ot-76-abc-uc.a.run.app');
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sbx-ot-76');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('accepts and refreshes the preview session on its issuing deployment and clears it on logout', async () => {
    const signIn = await setAuth(new Request(origin), fixtureAuth);
    const setCookie = signIn.headers.get('Set-Cookie')!;
    expect(setCookie).toMatch(/^__Host-preview_auth_session=/);
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('HttpOnly');

    const request = new Request(origin, {
      headers: { Cookie: setCookie.split(';')[0] },
    });
    const auth = await getAuth(request);
    expect(auth).toMatchObject({ id: 'guardian' });
    expect(
      (await refreshHeaders(request, auth!)).headers['Set-Cookie'],
    ).toMatch(/^__Host-preview_auth_session=/);
    const cleared = (await logout(request)).headers.get('Set-Cookie');
    expect(cleared).toMatch(/^__Host-preview_auth_session=;/);
    expect(cleared).toContain('Expires=');
  });

  it('rejects the same preview cookie on other origins, differently configured branches, and production', async () => {
    const signIn = await setAuth(new Request(origin), fixtureAuth);
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const headers = { Cookie: cookie };

    expect(
      await getAuth(
        new Request('https://another-preview.run.app', { headers }),
      ),
    ).toBeUndefined();

    vi.stubEnv('PREVIEW_BRANCH', 'ot-81');
    vi.stubEnv('API_URL', 'https://onetrick-ot-81-abc-uc.a.run.app');
    vi.stubEnv('FIRESTORE_DATABASE_ID', 'sbx-ot-81');
    expect(await getAuth(new Request(origin, { headers }))).toBeUndefined();

    vi.stubEnv('PREVIEW_LOGIN_TOKEN', undefined);
    expect(
      await getAuth(new Request('https://d2onetrick.com', { headers })),
    ).toBeUndefined();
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
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', undefined);
    expect(
      await getAuth(new Request('https://d2onetrick.com', { headers })),
    ).toBeUndefined();
  });

  it('keeps existing production sessions working with preview login disabled', async () => {
    vi.stubEnv('PREVIEW_LOGIN_TOKEN', undefined);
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
