import { RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type AuthResponse, updateSession } from '~/api';

import { action } from './update-session';

vi.mock('~/.server/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/.server/auth')>();
  return {
    ...actual,
    getAuth: vi.fn(),
  };
});

vi.mock('~/api', () => ({
  updateSession: vi.fn(),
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
  return new Request('https://d2onetrick.com/action/update-session', {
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
    pattern: '/action/update-session',
  } as unknown as Parameters<typeof action>[0];
}

describe('update-session action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an error when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const result = await action(
      makeArgs(makeRequest({ sessionId: 'sess-1', name: 'Trials' })),
    );

    expect(result).toEqual({ error: 'No auth token' });
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('validates sessionId and name fields before calling the API', async () => {
    vi.mocked(getAuth).mockResolvedValue(mockAuth);

    expect(await action(makeArgs(makeRequest({ name: 'Trials' })))).toEqual({
      error: 'No session id provided',
    });

    expect(
      await action(makeArgs(makeRequest({ sessionId: 'sess-1' }))),
    ).toEqual({ error: 'Name required' });

    expect(updateSession).not.toHaveBeenCalled();
  });

  it('returns API errors and handles empty data responses', async () => {
    vi.mocked(getAuth).mockResolvedValue(mockAuth);
    vi.mocked(updateSession).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Forbidden' },
    } as Awaited<ReturnType<typeof updateSession>>);

    expect(
      await action(
        makeArgs(makeRequest({ sessionId: 'sess-1', name: 'Trials' })),
      ),
    ).toEqual({ error: { message: 'Forbidden' } });

    vi.mocked(updateSession).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof updateSession>>);

    expect(
      await action(
        makeArgs(makeRequest({ sessionId: 'sess-1', name: 'Trials' })),
      ),
    ).toEqual({ error: 'No data' });
  });

  it('updates session name and description and redirects back', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(updateSession).mockResolvedValueOnce({
      data: { id: 'sess-1' },
      error: undefined,
    } as Awaited<ReturnType<typeof updateSession>>);

    const response = (await action(
      makeArgs(
        makeRequest(
          {
            sessionId: 'sess-1',
            name: 'Flawless Card',
            description: 'Solo queue run',
          },
          {
            Referer:
              'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
          },
        ),
      ),
    )) as Response;

    expect(updateSession).toHaveBeenCalledWith({
      path: { sessionId: 'sess-1' },
      body: {
        name: 'Flawless Card',
        description: 'Solo queue run',
      },
      headers: {
        Authorization: 'Bearer access-token',
        'X-Membership-ID': 'mem-primary',
        'X-User-ID': 'user-1',
      },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-1/c/char-1/sessions/sess-1',
    );
  });
});
