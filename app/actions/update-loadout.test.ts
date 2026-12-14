import { RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type AuthResponse, updateSnapshot } from '~/api';

import { action } from './update-loadout';

vi.mock('~/.server/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/.server/auth')>();
  return {
    ...actual,
    getAuth: vi.fn(),
  };
});

vi.mock('~/api', () => ({
  updateSnapshot: vi.fn(),
}));

const mockAuth: AuthResponse = {
  id: 'user-1',
  accessToken: 'access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-primary',
  timestamp: new Date('2026-12-01T00:00:00Z'),
};

function makeRequest(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }
  return new Request('https://d2onetrick.com/action/update-loadout', {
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
    pattern: '/action/update-loadout',
  } as unknown as Parameters<typeof action>[0];
}

describe('update-loadout action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an error when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const result = await action(
      makeArgs(makeRequest({ snapshotId: 'snap-1', name: 'Void Hunter' })),
    );

    expect(result).toEqual({ error: 'No auth token' });
    expect(updateSnapshot).not.toHaveBeenCalled();
  });

  it('validates snapshotId and name before calling updateSnapshot', async () => {
    vi.mocked(getAuth).mockResolvedValue(mockAuth);

    expect(
      await action(makeArgs(makeRequest({ name: 'Void Hunter' }))),
    ).toEqual({ error: 'No snapshot id provided' });

    expect(
      await action(makeArgs(makeRequest({ snapshotId: 'snap-1' }))),
    ).toEqual({ error: 'Name required' });

    expect(updateSnapshot).not.toHaveBeenCalled();
  });

  it('returns API errors and handles missing data', async () => {
    vi.mocked(getAuth).mockResolvedValue(mockAuth);
    vi.mocked(updateSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Not found' },
    } as Awaited<ReturnType<typeof updateSnapshot>>);

    expect(
      await action(
        makeArgs(makeRequest({ snapshotId: 'snap-1', name: 'Void Hunter' })),
      ),
    ).toEqual({ error: { message: 'Not found' } });

    vi.mocked(updateSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof updateSnapshot>>);

    expect(
      await action(
        makeArgs(makeRequest({ snapshotId: 'snap-1', name: 'Void Hunter' })),
      ),
    ).toEqual({ error: 'No data' });
  });

  it('updates snapshot metadata and redirects back to same-origin referer', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(updateSnapshot).mockResolvedValueOnce({
      data: { id: 'snap-1' },
      error: undefined,
    } as Awaited<ReturnType<typeof updateSnapshot>>);

    const response = (await action(
      makeArgs(
        makeRequest(
          {
            snapshotId: 'snap-1',
            name: 'Solar Rose',
            description: 'Main 3v3 setup',
          },
          {
            Referer:
              'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1',
          },
        ),
      ),
    )) as Response;

    expect(updateSnapshot).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-1' },
      body: {
        name: 'Solar Rose',
        description: 'Main 3v3 setup',
      },
      headers: {
        Authorization: 'Bearer access-token',
        'X-Membership-ID': 'mem-primary',
        'X-User-ID': 'user-1',
      },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-1/c/char-1/loadouts/snap-1',
    );
  });
});
