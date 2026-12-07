import { RouterContextProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loader } from './login';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn() }),
}));

describe('login options', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['https://onetrick-sandbox-abc-uc.a.run.app', true],
    ['https://api.d2onetrick.com', false],
    [undefined, false],
  ])(
    'shows preview sign-in only for a configured sandbox API (%s)',
    async (apiUrl, enabled) => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('API_URL', apiUrl);
      vi.stubEnv('PREVIEW_BRANCH', 'ot-76');
      vi.stubEnv('FIRESTORE_DATABASE_ID', 'sandbox');
      vi.stubEnv('PREVIEW_LOGIN_TOKEN', 'preview-login-test-token');
      vi.stubEnv('PREVIEW_SESSION_SECRET', 'preview-session-test-secret');

      const url = new URL('https://example.test/login');
      const data = await loader({
        request: new Request(url),
        url,
        pattern: '/login',
        params: {},
        context: new RouterContextProvider(),
      });

      expect(data).toEqual({
        error: null,
        showDevLogin: false,
        showPreviewLogin: enabled,
      });
    },
  );
});
