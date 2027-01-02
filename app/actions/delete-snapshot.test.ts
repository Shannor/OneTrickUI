import { describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { deleteSnapshot } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeActionArgs, makeFormRequest } from '~/test/router-helpers';

import { action } from './delete-snapshot';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  deleteSnapshot: vi.fn(),
}));

describe('deleteSnapshot action', () => {
  it('returns error when snapshotId is missing', async () => {
    const request = makeFormRequest(
      'http://localhost/action/delete-snapshot',
      {},
    );

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'No snapshot id provided' });
  });

  it('returns error when user is unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({ error: 'Unauthorized' });
  });

  it('prevents user from deleting another user snapshot', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
      userId: 'user-other-2',
    });

    const result = await action(
      makeActionArgs({
        request,
        params: { id: 'user-other-2', characterId: 'char-456' },
      }),
    );
    expect(result).toEqual({
      error: 'Forbidden: You can only delete your own loadouts',
    });
    expect(deleteSnapshot).not.toHaveBeenCalled();
  });

  it('calls deleteSnapshot API with correct headers when user is authorized', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
      userId: 'user-auth-1',
      characterId: 'char-456',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    )) as Response;
    expect(deleteSnapshot).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-123' },
      headers: {
        Authorization: 'Bearer token-123',
        'X-Membership-ID': 'mem-123',
        'X-User-ID': 'user-auth-1',
      },
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-auth-1/c/char-456/loadouts?toast=snapshot_deleted&deletedSnapshot=snap-123',
    );
  });

  it('preserves active filter query params from redirectTo alongside toast=snapshot_deleted', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
      userId: 'user-auth-1',
      characterId: 'char-456',
      redirectTo:
        '/profile/user-auth-1/c/char-456/loadouts?kinetic=1001&mode=trials&toast=old',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-auth-1/c/char-456/loadouts?kinetic=1001&mode=trials&toast=snapshot_deleted&deletedSnapshot=snap-123',
    );
  });

  it.each([
    'https://evil.example/steal',
    '/\t/a//evil.com',
    '//evil.example/steal',
    '/profile/other-user/c/char-456/loadouts?kinetic=1001',
  ])(
    'falls back to character loadouts URL when redirectTo is unsafe (%j)',
    async (redirectTo) => {
      vi.mocked(getAuth).mockResolvedValueOnce(
        makeAuthResponse({
          id: 'user-auth-1',
          accessToken: 'token-123',
          primaryMembershipId: 'mem-123',
        }),
      );
      vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

      const request = makeFormRequest(
        'http://localhost/action/delete-snapshot',
        {
          snapshotId: 'snap-123',
          userId: 'user-auth-1',
          characterId: 'char-456',
          redirectTo,
        },
      );

      const response = (await action(
        makeActionArgs({
          request,
          params: { id: 'user-auth-1', characterId: 'char-456' },
        }),
      )) as Response;

      expect(response.status).toBe(302);
      expect(response.headers.get('Location')).toBe(
        '/profile/user-auth-1/c/char-456/loadouts?toast=snapshot_deleted&deletedSnapshot=snap-123',
      );
    },
  );

  it('drops query params when redirectTo matches the expected path on a different origin', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const request = makeFormRequest(
      'https://d2onetrick.com/action/delete-snapshot',
      {
        snapshotId: 'snap-123',
        userId: 'user-auth-1',
        characterId: 'char-456',
        redirectTo:
          'https://evil.example/profile/user-auth-1/c/char-456/loadouts?kinetic=1001',
      },
    );

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-auth-1/c/char-456/loadouts?toast=snapshot_deleted&deletedSnapshot=snap-123',
    );
  });

  it('falls back to the authenticated profile URL when characterId is not a valid route segment', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
      userId: 'user-auth-1',
      characterId: '../../../../evil.com',
      redirectTo: '/profile/user-auth-1/c/char-456/loadouts?kinetic=1001',
    });

    const response = (await action(
      makeActionArgs({
        request,
        params: { id: 'user-auth-1', characterId: 'char-456' },
      }),
    )) as Response;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-auth-1?toast=snapshot_deleted',
    );
  });

  it('returns error when deleteSnapshot API fails', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-auth-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );

    const error = makeOneTrickError({ message: 'Snapshot not found' });
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiError(error, 404));

    const request = makeFormRequest('http://localhost/action/delete-snapshot', {
      snapshotId: 'snap-123',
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
