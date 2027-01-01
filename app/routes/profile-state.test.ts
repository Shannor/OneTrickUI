import {
  RouterContextProvider,
  type ShouldRevalidateFunctionArgs,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth, getCachedUser, refreshHeaders } from '~/.server/auth';
import { cacheControlContext } from '~/.server/cache-control';
import type { AuthResponse, Profile } from '~/api';

import { loader, shouldRevalidate } from './profile-state';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
  getCachedUser: vi.fn(),
  refreshHeaders: vi.fn(),
}));

const baseProfile: Profile = {
  id: 'user-owner',
  displayName: 'Zone 6 Weegee',
  uniqueName: 'Zone 6 Weegee#1234',
  membershipId: 'mem-1',
  characters: [],
};

const ownerAuth: AuthResponse = {
  id: 'user-owner',
  accessToken: 'access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-1',
  timestamp: new Date('2026-12-01T00:00:00Z'),
};

function makeContext() {
  const cacheState = { publicEligible: false, optOut: false };
  const context = new RouterContextProvider();
  context.set(cacheControlContext, cacheState);
  return { context, cacheState };
}

function makeLoaderArgs(userId: string, context: RouterContextProvider) {
  const request = new Request(`https://d2onetrick.com/profile/${userId}`);
  return {
    params: { id: userId },
    request,
    context,
    url: new URL(request.url),
    pattern: '/profile/:id',
  } as unknown as Parameters<typeof loader>[0];
}

describe('profile-state loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [undefined, false],
    ['false', false],
    ['true', true],
  ])(
    'returns a private owner payload with preview flag %s',
    async (flag, enabled) => {
      vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', flag);
      vi.mocked(getAuth).mockResolvedValueOnce(ownerAuth);
      vi.mocked(getCachedUser).mockResolvedValueOnce({
        data: baseProfile,
        error: undefined,
        response: new Response(null, { status: 200 }),
      } as Awaited<ReturnType<typeof getCachedUser>>);
      vi.mocked(refreshHeaders).mockResolvedValueOnce({
        headers: { 'Set-Cookie': '__auth_session=refreshed; Path=/' },
      });

      const { context, cacheState } = makeContext();
      const result = await loader(makeLoaderArgs('user-owner', context));

      expect(refreshHeaders).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        data: {
          profile: baseProfile,
          isSignedIn: true,
          type: 'owner',
          auth: ownerAuth,
          globalLoadoutCompare: enabled,
        },
        init: {
          headers: { 'Set-Cookie': '__auth_session=refreshed; Path=/' },
        },
      });
      expect(cacheState).toEqual({ publicEligible: false, optOut: false });
    },
  );

  it('returns signed-in viewer payload with refreshed session headers when inspecting another user profile', async () => {
    const otherProfile: Profile = {
      ...baseProfile,
      id: 'user-other',
      displayName: 'Rival Guardian',
    };
    vi.mocked(getAuth).mockResolvedValueOnce(ownerAuth);
    vi.mocked(getCachedUser).mockResolvedValueOnce({
      data: otherProfile,
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof getCachedUser>>);
    vi.mocked(refreshHeaders).mockResolvedValueOnce({
      headers: { 'Set-Cookie': '__auth_session=refreshed; Path=/' },
    });

    const { context, cacheState } = makeContext();
    const result = await loader(makeLoaderArgs('user-other', context));

    expect(refreshHeaders).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      data: {
        profile: otherProfile,
        isSignedIn: true,
        type: 'viewer',
        auth: ownerAuth,
      },
      init: {
        headers: { 'Set-Cookie': '__auth_session=refreshed; Path=/' },
      },
    });
    expect(cacheState).toEqual({ publicEligible: false, optOut: false });
  });

  it('returns public viewer payload and marks response publicly cacheable for anonymous visitors', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getCachedUser).mockResolvedValueOnce({
      data: baseProfile,
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof getCachedUser>>);

    const { context, cacheState } = makeContext();
    const result = await loader(makeLoaderArgs('user-owner', context));

    expect(refreshHeaders).not.toHaveBeenCalled();
    expect(result).toEqual({
      profile: baseProfile,
      isSignedIn: false,
      type: 'viewer',
      auth: undefined,
    });
    expect(cacheState).toEqual({ publicEligible: true, optOut: false });
  });

  it('returns HTTP 404 with the profile not-found state and opts out of public cache', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(ownerAuth);
    vi.mocked(getCachedUser).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'User does not exist' },
      response: new Response(null, { status: 404 }),
    } as Awaited<ReturnType<typeof getCachedUser>>);

    const { context, cacheState } = makeContext();
    const result = await loader(makeLoaderArgs('missing-user', context));

    expect(refreshHeaders).not.toHaveBeenCalled();
    expect(cacheState).toEqual({ publicEligible: false, optOut: true });
    expect(result).toMatchObject({
      data: {
        type: 'error',
        error: 'User does not exist',
        status: 404,
        isNotFound: true,
        isSignedIn: true,
      },
      init: { status: 404 },
    });
  });

  it('opts out of public cache with default error message when profile fetch fails without error body', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getCachedUser).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
      response: new Response(null, { status: 502 }),
    } as unknown as Awaited<ReturnType<typeof getCachedUser>>);

    const { context, cacheState } = makeContext();
    const result = await loader(makeLoaderArgs('broken-user', context));

    expect(cacheState).toEqual({ publicEligible: false, optOut: true });
    expect(result).toEqual({
      type: 'error',
      error: 'Profile not found',
      status: 502,
      isNotFound: false,
      isSignedIn: false,
    });
  });
});

describe('profile-state shouldRevalidate', () => {
  function makeArgs(
    overrides: Partial<ShouldRevalidateFunctionArgs>,
  ): ShouldRevalidateFunctionArgs {
    return {
      currentParams: { id: 'user-owner' },
      nextParams: { id: 'user-owner' },
      currentUrl: new URL('https://d2onetrick.com/profile/user-owner/c/char-1'),
      nextUrl: new URL(
        'https://d2onetrick.com/profile/user-owner/c/char-1/sessions',
      ),
      defaultShouldRevalidate: true,
      ...overrides,
    } as ShouldRevalidateFunctionArgs;
  }

  it('skips revalidation on GET navigation within the same profile', () => {
    expect(shouldRevalidate(makeArgs({}))).toBe(false);
    expect(shouldRevalidate(makeArgs({ formMethod: 'GET' }))).toBe(false);
  });

  it('revalidates when navigating to a different profile id', () => {
    expect(
      shouldRevalidate(makeArgs({ nextParams: { id: 'user-other' } })),
    ).toBe(true);
  });

  it('delegates to defaultShouldRevalidate on non-GET mutations', () => {
    expect(
      shouldRevalidate(
        makeArgs({ formMethod: 'POST', defaultShouldRevalidate: true }),
      ),
    ).toBe(true);
    expect(
      shouldRevalidate(
        makeArgs({ formMethod: 'DELETE', defaultShouldRevalidate: false }),
      ),
    ).toBe(false);
  });
});
