import { RouterContextProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loader } from './login';

const { signInToPreview } = vi.hoisted(() => ({ signInToPreview: vi.fn() }));
vi.mock('~/.server/auth', () => ({ getAuth: vi.fn(), signInToPreview }));
vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({ set: vi.fn() }),
}));

describe('login options', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each([
    ['https://onetrick-sandbox-abc-uc.a.run.app', true],
    ['https://api.d2onetrick.com', false],
    [undefined, false],
  ])(
    'starts automatic sign-in only for a configured sandbox API (%s)',
    async (apiUrl, enabled) => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('API_URL', apiUrl);
      vi.stubEnv('PREVIEW_BRANCH', 'ot-76');
      vi.stubEnv('K_SERVICE', 'onetrickui-ot-76');
      vi.stubEnv('FIRESTORE_DATABASE_ID', 'sandbox');
      vi.stubEnv(
        'PREVIEW_IAP_AUDIENCE',
        '/projects/123/locations/us-central1/services/onetrickui-ot-76',
      );
      vi.stubEnv('PREVIEW_IAP_REVIEWER_EMAIL', 'reviewer@example.com');
      vi.stubEnv('DEV_USER_ID', 'preview-guardian');
      const redirected = new Response(null, {
        status: 302,
        headers: { Location: '/profile/preview-guardian' },
      });
      signInToPreview.mockResolvedValue(redirected);
      vi.stubEnv('PREVIEW_SESSION_SECRET', 'preview-session-test-secret');

      const url = new URL('https://example.test/login');
      const data = await loader({
        request: new Request(url),
        url,
        pattern: '/login',
        params: {},
        context: new RouterContextProvider(),
      });

      if (enabled) {
        expect(data).toBe(redirected);
        expect(signInToPreview).toHaveBeenCalledWith(
          expect.any(Request),
          expect.objectContaining({ userId: 'preview-guardian' }),
        );
      } else {
        expect(data).toEqual({ error: null, showDevLogin: false });
        expect(signInToPreview).not.toHaveBeenCalled();
      }
    },
  );
});
