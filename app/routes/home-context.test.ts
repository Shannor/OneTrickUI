import { RouterContextProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixtureAuth, getAuth } from '~/.server/auth';
import { getCharacterBaseline, getEquippedBuild } from '~/api';

import { loader } from './home-context';

vi.mock('~/.server/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/auth')>()),
  getAuth: vi.fn(),
}));
vi.mock('~/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api')>()),
  getCharacterBaseline: vi.fn(),
  getEquippedBuild: vi.fn(),
}));

function loadContext(section: string) {
  const path = `/resources/home/player/hunter/${section}`;
  return loader({
    context: new RouterContextProvider(),
    params: { userId: 'player', characterId: 'hunter', section },
    request: new Request(`http://localhost${path}`),
    url: new URL(`http://localhost${path}`),
    pattern: '/resources/home/:userId/:characterId/:section',
  });
}

describe('home context loader', () => {
  afterEach(() => vi.resetAllMocks());

  it('blocks unauthenticated users and signed-in viewers', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    expect((await loadContext('build')).init?.status).toBe(401);

    vi.mocked(getAuth).mockResolvedValueOnce(
      createFixtureAuth('viewer', '123'),
    );
    expect((await loadContext('baseline')).init?.status).toBe(403);
    expect(getEquippedBuild).not.toHaveBeenCalled();
    expect(getCharacterBaseline).not.toHaveBeenCalled();
  });

  it('loads the requested section with the owner’s credentials and private caching', async () => {
    const auth = createFixtureAuth('player', '123');
    vi.mocked(getAuth).mockResolvedValue(auth);
    vi.mocked(getEquippedBuild).mockResolvedValue({
      data: { checkedAt: new Date(), weapons: [], exoticArmor: [] },
      error: undefined,
      request: new Request('http://localhost'),
      response: new Response(),
    });

    const result = await loadContext('build');
    expect(result.data.section).toBe('build');
    expect(result.init?.headers).toEqual({
      'Cache-Control': 'private, no-store',
    });
    expect(getEquippedBuild).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: auth.accessToken,
        path: { userId: 'player', characterId: 'hunter' },
      }),
    );
    expect(getCharacterBaseline).not.toHaveBeenCalled();
  });

  it('leaves build loading independent of a baseline error', async () => {
    vi.mocked(getAuth).mockResolvedValue(createFixtureAuth('player', '123'));
    vi.mocked(getCharacterBaseline).mockRejectedValue(new Error('unavailable'));

    expect((await loadContext('baseline')).data).toEqual({
      section: 'unavailable',
    });
    expect(getEquippedBuild).not.toHaveBeenCalled();
  });
});
