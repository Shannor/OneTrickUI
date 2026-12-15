import { describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { deleteSession } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeActionArgs, makeFormRequest } from '~/test/router-helpers';

import { action } from './delete-session';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  deleteSession: vi.fn(),
}));

describe('deleteSession action', () => {
  it('returns error when sessionId is missing', async () => {
    const request = makeFormRequest(
      'http://localhost/action/delete-session',
      {},
    );

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'No session id provided' });
  });

  it('returns error when user is unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = makeFormRequest('http://localhost/action/delete-session', {
      sessionId: 'sess-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'Unauthorized' });
  });

  it('prevents user from deleting another user session', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    const request = makeFormRequest('http://localhost/action/delete-session', {
      sessionId: 'sess-123',
      userId: 'user-other-2',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-other-2', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({
      error: 'Forbidden: You can only delete your own sessions',
    });
    expect(deleteSession).not.toHaveBeenCalled();
  });

  it('calls deleteSession API with correct headers when user is authorized', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    vi.mocked(deleteSession).mockResolvedValueOnce(apiOk(undefined, 204));

    const request = makeFormRequest('http://localhost/action/delete-session', {
      sessionId: 'sess-123',
      userId: 'user-auth-1',
      characterId: 'char-456',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    )) as Response;
    expect(deleteSession).toHaveBeenCalledWith({
      path: { sessionId: 'sess-123' },
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'mem-123',
        'X-User-ID': 'user-auth-1',
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-auth-1/c/char-456/sessions?toast=session_deleted',
    );
  });

  it('returns error when deleteSession API fails', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    const error = makeOneTrickError({ message: 'Session not found' });
    vi.mocked(deleteSession).mockResolvedValueOnce(apiError(error, 404));

    const request = makeFormRequest('http://localhost/action/delete-session', {
      sessionId: 'sess-123',
      userId: 'user-auth-1',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error });
  });
});
