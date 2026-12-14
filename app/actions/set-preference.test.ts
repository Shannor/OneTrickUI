import { RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPreferences } from '~/.server/preferences';

import { action } from './set-preference';

function makeRequest(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }
  return new Request('https://d2onetrick.com/action/set-preference', {
    method: 'POST',
    headers,
    body: formData,
  });
}

function makeArgs(request: Request) {
  return {
    request,
    params: {},
    context: new RouterContextProvider(),
    url: new URL(request.url),
    pattern: '/action/set-preference',
  } as unknown as Parameters<typeof action>[0];
}

describe('set-preference action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an error message when characterId is missing', async () => {
    const result = await action(makeArgs(makeRequest({ profileId: 'user-1' })));

    expect(result).toEqual({ message: 'No character id' });
  });

  it('persists character and profile preferences in cookie and redirects to fallback redirectTo when no referer is sent', async () => {
    const response = (await action(
      makeArgs(
        makeRequest({
          characterId: 'char-hunter',
          emblemUrl: '/emblem.png',
          backgroundUrl: '/bg.png',
          title: 'Flawless',
          class: 'Hunter',
          light: '2010',
          race: 'Human',
          profileId: 'user-1',
          displayName: 'Zone 6 Weegee',
          uniqueName: 'Zone 6 Weegee#1234',
          membershipId: 'mem-1',
          redirectTo: '/profile/user-1/c/char-hunter',
        }),
      ),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-1/c/char-hunter',
    );
    const setCookie = response.headers.get('Set-Cookie');
    expect(setCookie).toContain('__preferences_session=');

    const saved = await getPreferences(
      new Request('https://d2onetrick.com/', {
        headers: { Cookie: setCookie!.split(';')[0] },
      }),
    );
    expect(saved.character).toMatchObject({
      id: 'char-hunter',
      class: 'Hunter',
      light: 2010,
      currentTitle: 'Flawless',
      race: 'Human',
      emblemURL: '/emblem.png',
      emblemBackgroundURL: '/bg.png',
    });
    expect(saved.profile).toEqual({
      id: 'user-1',
      displayName: 'Zone 6 Weegee',
      uniqueName: 'Zone 6 Weegee#1234',
      membershipId: 'mem-1',
    });
  });

  it('redirects back to same-origin referer and defaults light to 0 when omitted', async () => {
    const response = (await action(
      makeArgs(
        makeRequest(
          { characterId: 'char-titan', redirectTo: '/ignored-fallback' },
          { Referer: 'https://d2onetrick.com/profile/user-1' },
        ),
      ),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/profile/user-1');

    const cookie = response.headers.get('Set-Cookie')!.split(';')[0];
    const saved = await getPreferences(
      new Request('https://d2onetrick.com/', { headers: { Cookie: cookie } }),
    );
    expect(saved.character).toMatchObject({
      id: 'char-titan',
      light: 0,
    });
  });
});
