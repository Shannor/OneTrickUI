import { describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type Session, startSession } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeActionArgs, makeFormRequest } from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';

import { action } from './start-session';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  startSession: vi.fn(),
}));

describe('start-session action', () => {
  it('returns error when characterId is missing', async () => {
    const request = makeFormRequest('http://localhost/action/start-session', {
      userId: 'user-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: '' },
      }),
    );
    expect(result).toEqual({ error: 'No character id' });
  });

  it('returns error when userId is missing', async () => {
    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: '', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'No user id' });
  });

  it('returns error when user is unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'No auth token' });
  });

  it('returns error when startSession API returns an error', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-123',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-789',
      }),
    );

    const error = makeOneTrickError({ message: 'Internal Server Error' });
    vi.mocked(startSession).mockResolvedValueOnce(apiError(error, 500));

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error });
  });

  it('returns error when startSession returns no data', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-123',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-789',
      }),
    );

    vi.mocked(startSession).mockResolvedValueOnce(
      apiOk(undefined as unknown as Session, 201),
    );

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'No data' });
  });

  it('starts session and redirects to the new session page', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-123',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-789',
      }),
    );

    vi.mocked(startSession).mockResolvedValueOnce(
      apiOk(
        makeSession({
          id: 'sess-created-999',
          userId: 'user-123',
          characterId: 'char-456',
        }),
        201,
      ),
    );

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    )) as Response;

    expect(startSession).toHaveBeenCalledWith({
      body: {
        characterId: 'char-456',
        userId: 'user-123',
        trackComp: false,
      },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-Membership-ID': 'mem-789',
        'X-User-ID': 'user-123',
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-123/c/char-456/sessions/sess-created-999',
    );
  });

  it('forwards trackComp: true when trackComp is enabled in form data', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-123',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-789',
      }),
    );

    vi.mocked(startSession).mockResolvedValueOnce(
      apiOk(
        makeSession({
          id: 'sess-comp-999',
          userId: 'user-123',
          characterId: 'char-456',
        }),
        201,
      ),
    );

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
      trackComp: 'true',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    )) as Response;

    expect(startSession).toHaveBeenCalledWith({
      body: {
        characterId: 'char-456',
        userId: 'user-123',
        trackComp: true,
      },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-Membership-ID': 'mem-789',
        'X-User-ID': 'user-123',
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-123/c/char-456/sessions/sess-comp-999',
    );
  });

  it('redirects to redirectTo when provided in form data', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-123',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-789',
      }),
    );

    vi.mocked(startSession).mockResolvedValueOnce(
      apiOk(
        makeSession({
          id: 'sess-created-999',
          userId: 'user-123',
          characterId: 'char-456',
        }),
        201,
      ),
    );

    const request = makeFormRequest('http://localhost/action/start-session', {
      characterId: 'char-456',
      userId: 'user-123',
      redirectTo: '/custom/destination',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-123', characterId: 'char-456' },
      }),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/custom/destination');
  });
});
