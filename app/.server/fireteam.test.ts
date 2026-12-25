import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { getFireteam } from '~/api';
import { loader as fireteamRouteLoader } from '~/routes/fireteam';
import { apiOk, makeAuthResponse, makeFireteamMember } from '~/test/api-helpers';
import { makeLoaderArgs } from '~/test/router-helpers';

import {
  getFireteamData,
  isFireteamInviteUnregisteredEnabled,
} from './fireteam';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  getFireteam: vi.fn(),
}));

describe('getFireteamData', () => {
  const originalFlag = process.env.FIRETEAM_INVITE_UNREGISTERED;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.FIRETEAM_INVITE_UNREGISTERED;
    vi.mocked(getAuth).mockResolvedValue(
      makeAuthResponse({
        id: 'user-1',
        membershipId: 'mem-1',
        primaryMembershipId: 'primary-mem-1',
        accessToken: 'token-123',
      }),
    );
  });

  afterEach(() => {
    if (originalFlag === undefined) {
      delete process.env.FIRETEAM_INVITE_UNREGISTERED;
    } else {
      process.env.FIRETEAM_INVITE_UNREGISTERED = originalFlag;
    }
  });

  it('omits includeUnregistered query param when FIRETEAM_INVITE_UNREGISTERED is unset or false', async () => {
    vi.mocked(getFireteam).mockResolvedValueOnce(
      apiOk([makeFireteamMember({ id: 'user-1', membershipId: 'mem-1' })]),
    );

    const result = await getFireteamData(
      new Request('http://localhost/profile/user-1/c/char-1/fireteam'),
    );

    expect(result.status).toBe('success');
    expect(isFireteamInviteUnregisteredEnabled()).toBe(false);
    expect(getFireteam).toHaveBeenCalledWith({
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'primary-mem-1',
        'X-User-ID': 'user-1',
      },
    });

    process.env.FIRETEAM_INVITE_UNREGISTERED = 'false';
    vi.mocked(getFireteam).mockResolvedValueOnce(apiOk([]));

    await getFireteamData(
      new Request('http://localhost/profile/user-1/c/char-1/fireteam'),
    );

    expect(isFireteamInviteUnregisteredEnabled()).toBe(false);
    expect(getFireteam).toHaveBeenLastCalledWith({
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'primary-mem-1',
        'X-User-ID': 'user-1',
      },
    });
  });

  it('passes includeUnregistered: true when FIRETEAM_INVITE_UNREGISTERED=true', async () => {
    process.env.FIRETEAM_INVITE_UNREGISTERED = 'true';
    vi.mocked(getFireteam).mockResolvedValueOnce(
      apiOk([
        makeFireteamMember({
          id: 'user-1',
          membershipId: 'mem-1',
          registered: true,
        }),
        makeFireteamMember({
          id: '',
          membershipId: 'mem-unreg',
          displayName: 'NewFriend#4821',
          characters: [],
          registered: false,
        }),
      ]),
    );

    const result = await getFireteamData(
      new Request('http://localhost/profile/user-1/c/char-1/fireteam'),
    );

    expect(result.status).toBe('success');
    expect(isFireteamInviteUnregisteredEnabled()).toBe(true);
    expect(getFireteam).toHaveBeenCalledWith({
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'primary-mem-1',
        'X-User-ID': 'user-1',
      },
      query: {
        includeUnregistered: true,
      },
    });
    if (result.status === 'success') {
      expect(result.fireteam).toHaveLength(2);
      expect(result.fireteam[1].registered).toBe(false);
    }
  });

  it('threads FIRETEAM_INVITE_UNREGISTERED flag off and on through the real routes/fireteam loader', async () => {
    const registeredMember = makeFireteamMember({
      id: 'user-1',
      membershipId: 'mem-1',
      registered: true,
    });
    const unregisteredMember = makeFireteamMember({
      id: '',
      membershipId: 'mem-unreg',
      displayName: 'NewFriend#4821',
      characters: [],
      registered: false,
    });

    vi.mocked(getFireteam).mockResolvedValueOnce(apiOk([registeredMember]));
    const offResult = await fireteamRouteLoader(
      makeLoaderArgs({
        request: new Request(
          'http://localhost/profile/user-1/c/char-1/fireteam',
        ),
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(getFireteam).toHaveBeenCalledWith({
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'primary-mem-1',
        'X-User-ID': 'user-1',
      },
    });
    expect(offResult.data.members).toEqual([registeredMember]);

    process.env.FIRETEAM_INVITE_UNREGISTERED = 'true';
    vi.mocked(getFireteam).mockResolvedValueOnce(
      apiOk([registeredMember, unregisteredMember]),
    );
    const onResult = await fireteamRouteLoader(
      makeLoaderArgs({
        request: new Request(
          'http://localhost/profile/user-1/c/char-1/fireteam',
        ),
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(getFireteam).toHaveBeenLastCalledWith({
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'primary-mem-1',
        'X-User-ID': 'user-1',
      },
      query: {
        includeUnregistered: true,
      },
    });
    expect(onResult.data.members).toEqual([
      registeredMember,
      unregisteredMember,
    ]);
  });
});
