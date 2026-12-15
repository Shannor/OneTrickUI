import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth, setAuth } from '~/.server/auth';
import { login } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeLoaderArgs } from '~/test/router-helpers';

import { loader } from './oauth';

vi.mock('~/api', () => ({
  login: vi.fn(),
}));

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn().mockResolvedValue(undefined),
  setAuth: vi.fn((_req: Request, data: { id: string }) => {
    return new Response(null, {
      status: 302,
      headers: { Location: `/profile/${data.id}` },
    });
  }),
}));

describe('oauth loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns error when Bungie returns an OAuth error param', async () => {
    const request = new Request(
      'http://d2onetrick.com/oauth?error=access_denied&error_description=User+cancelled',
    );
    const result = await loader(makeLoaderArgs({ request }));

    expect(result).toEqual({ error: 'User cancelled' });
  });

  it('returns error when authorization code is missing', async () => {
    const request = new Request('http://d2onetrick.com/oauth');
    const result = await loader(makeLoaderArgs({ request }));

    expect(result).toEqual({
      error: 'Missing authorization code from Bungie.',
    });
  });

  it('returns error when backend login API call fails', async () => {
    vi.mocked(login).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'invalid_grant: AuthorizationCodeInvalid',
        }),
        500,
      ),
    );

    const request = new Request(
      'http://d2onetrick.com/oauth?code=d5439663e6f6f1ff025d49d92534ed88&state=1234',
      {
        headers: {
          'user-agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)',
        },
      },
    );

    const result = await loader(makeLoaderArgs({ request }));

    expect(result).toEqual({
      error: 'invalid_grant: AuthorizationCodeInvalid',
    });
    expect(login).toHaveBeenCalledWith({
      body: { code: 'd5439663e6f6f1ff025d49d92534ed88' },
    });
  });

  it('sets auth cookie and redirects on successful login', async () => {
    const mockAuthResponse = makeAuthResponse({
      id: '12345',
      accessToken: 'jwt-token',
      refreshToken: 'refresh-token',
      refreshExpiresIn: 7776000,
      membershipId: '12345',
      primaryMembershipId: '12345',
    });

    vi.mocked(login).mockResolvedValueOnce(apiOk(mockAuthResponse));

    const request = new Request(
      'http://d2onetrick.com/oauth?code=d5439663e6f6f1ff025d49d92534ed88&state=1234',
    );

    await loader(makeLoaderArgs({ request }));

    expect(setAuth).toHaveBeenCalledWith(request, mockAuthResponse);
  });

  it('redirects immediately if user is already authenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: '999',
        accessToken: 'jwt-token',
        refreshToken: 'refresh-token',
        refreshExpiresIn: 7776000,
        membershipId: '999',
        primaryMembershipId: '999',
      }),
    );

    const request = new Request(
      'http://d2onetrick.com/oauth?code=d5439663e6f6f1ff025d49d92534ed88',
    );

    const res = await loader(makeLoaderArgs({ request }));

    expect(res).toBeInstanceOf(Response);
    if (!(res instanceof Response)) {
      throw new Error('Expected redirect Response');
    }
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/profile/999');
    expect(login).not.toHaveBeenCalled();
  });
});
