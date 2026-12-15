import { describe, expect, it, vi } from 'vitest';
import { getPreferences, setPreferences } from '~/.server/preferences';
import { makeActionArgs, makeFormRequest } from '~/test/router-helpers';

import { action } from './set-fireteam';

vi.mock('~/.server/preferences', () => ({
  getPreferences: vi.fn(),
  setPreferences: vi.fn(),
}));

describe('set-fireteam action', () => {
  it('returns null if characterId or userId is missing', async () => {
    const request = makeFormRequest('http://localhost/action/set-fireteam', {});

    const result = await action(makeActionArgs({ request }));
    expect(result).toBeNull();
  });

  it('updates fireteam preferences and redirects back', async () => {
    vi.mocked(getPreferences).mockResolvedValueOnce({
      fireteam: {
        'user-1': 'char-hunter',
      },
    });

    vi.mocked(setPreferences).mockResolvedValueOnce({
      headers: {
        'Set-Cookie': '__preferences_session=abc123',
      },
    });

    const request = makeFormRequest('http://localhost/action/set-fireteam', {
      characterId: 'char-warlock',
      userId: 'user-2',
      redirect: '/profile/user-1/c/char-hunter/fireteam',
    });

    const response = (await action(makeActionArgs({ request }))) as Response;

    expect(setPreferences).toHaveBeenCalledWith(request, {
      fireteam: {
        'user-1': 'char-hunter',
        'user-2': 'char-warlock',
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Set-Cookie')).toBe(
      '__preferences_session=abc123',
    );
  });

  it('updates URL characterId segment when modifying profile owner character', async () => {
    vi.mocked(getPreferences).mockResolvedValueOnce({
      fireteam: {},
    });

    vi.mocked(setPreferences).mockResolvedValueOnce({
      headers: {
        'Set-Cookie': '__preferences_session=abc123',
      },
    });

    const request = makeFormRequest('http://localhost/action/set-fireteam', {
      characterId: 'char-titan',
      userId: 'user-1',
      redirect: '/profile/user-1/c/char-hunter/fireteam',
    });

    const response = (await action(makeActionArgs({ request }))) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-1/c/char-titan/fireteam',
    );
  });
});
