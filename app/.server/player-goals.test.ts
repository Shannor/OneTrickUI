import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { listCharacterGoals } from '~/api';

import { loadPlayerGoals } from './player-goals';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/api', () => ({ listCharacterGoals: vi.fn() }));

const url = 'https://example.com/profile/owner/c/hunter';
const signedInRequest = new Request(url, {
  headers: { Cookie: '__auth_session=test' },
});

describe('loadPlayerGoals', () => {
  beforeEach(() => vi.resetAllMocks());

  it('skips the API for guests and signed-in viewers', async () => {
    await expect(
      loadPlayerGoals(new Request(url), 'owner', 'hunter'),
    ).resolves.toBeUndefined();
    expect(getAuth).not.toHaveBeenCalled();

    vi.mocked(getAuth).mockResolvedValueOnce({ id: 'viewer' } as Awaited<
      ReturnType<typeof getAuth>
    >);
    await expect(
      loadPlayerGoals(signedInRequest, 'owner', 'hunter'),
    ).resolves.toBeUndefined();
    expect(listCharacterGoals).not.toHaveBeenCalled();
  });

  it('returns the selected character goals for its owner', async () => {
    const characterGoals = {
      goals: [],
      suggestions: [],
      needsTrackedMatches: true,
    };
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'owner',
      accessToken: 'test-token',
      primaryMembershipId: 'membership',
    } as Awaited<ReturnType<typeof getAuth>>);
    vi.mocked(listCharacterGoals).mockResolvedValueOnce({
      data: characterGoals,
      response: new Response(),
    } as Awaited<ReturnType<typeof listCharacterGoals>>);

    await expect(
      loadPlayerGoals(signedInRequest, 'owner', 'hunter'),
    ).resolves.toEqual(characterGoals);
    expect(listCharacterGoals).toHaveBeenCalledWith({
      path: { userId: 'owner', characterId: 'hunter' },
      headers: {
        Authorization: 'Bearer test-token',
        'X-Membership-ID': 'membership',
        'X-User-ID': 'owner',
      },
    });
  });

  it('returns unavailable when the SDK resolves a transport failure without a response', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({ id: 'owner' } as Awaited<
      ReturnType<typeof getAuth>
    >);
    vi.mocked(listCharacterGoals).mockResolvedValueOnce({
      error: new TypeError('Network error'),
      response: undefined,
    } as unknown as Awaited<ReturnType<typeof listCharacterGoals>>);

    await expect(
      loadPlayerGoals(signedInRequest, 'owner', 'hunter'),
    ).resolves.toBeNull();
  });
});
