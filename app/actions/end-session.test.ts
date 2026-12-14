import { RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type AuthResponse, completeSession } from '~/api';

import { action } from './end-session';

vi.mock('~/.server/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/.server/auth')>();
  return {
    ...actual,
    getAuth: vi.fn(),
  };
});

vi.mock('~/api', () => ({
  completeSession: vi.fn(),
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
  return new Request('https://d2onetrick.com/action/end-session', {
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
    pattern: '/action/end-session',
  } as unknown as Parameters<typeof action>[0];
}

describe('end-session action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an error when characterId is missing', async () => {
    const result = await action(makeArgs(makeRequest({ sessionId: 'sess-1' })));

    expect(result).toEqual({ error: 'No character id' });
    expect(getAuth).not.toHaveBeenCalled();
  });

  it('returns an error when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const result = await action(
      makeArgs(makeRequest({ characterId: 'char-1', sessionId: 'sess-1' })),
    );

    expect(result).toEqual({ error: 'No auth token' });
    expect(completeSession).not.toHaveBeenCalled();
  });

  it('returns an error when sessionId is missing', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);

    const result = await action(
      makeArgs(makeRequest({ characterId: 'char-1' })),
    );

    expect(result).toEqual({ error: 'No session id provided' });
    expect(completeSession).not.toHaveBeenCalled();
  });

  it('returns API error when completeSession fails', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(completeSession).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Session already completed' },
    } as Awaited<ReturnType<typeof completeSession>>);

    const result = await action(
      makeArgs(makeRequest({ characterId: 'char-1', sessionId: 'sess-1' })),
    );

    expect(result).toEqual({
      error: { message: 'Session already completed' },
    });
  });

  it('returns No data when completeSession resolves without data or error', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(completeSession).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof completeSession>>);

    const result = await action(
      makeArgs(makeRequest({ characterId: 'char-1', sessionId: 'sess-1' })),
    );

    expect(result).toEqual({ error: 'No data' });
  });

  it('completes the session with auth headers and redirects back to same-origin referer', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(completeSession).mockResolvedValueOnce({
      data: { id: 'sess-1' },
      error: undefined,
    } as Awaited<ReturnType<typeof completeSession>>);

    const response = (await action(
      makeArgs(
        makeRequest(
          { characterId: 'char-1', sessionId: 'sess-1' },
          { Referer: 'https://d2onetrick.com/profile/user-1/c/char-1' },
        ),
      ),
    )) as Response;

    expect(completeSession).toHaveBeenCalledWith({
      path: { sessionId: 'sess-1' },
      body: {
        characterId: 'char-1',
        completedAt: expect.any(String),
      },
      headers: {
        Authorization: 'Bearer access-token',
        'X-Membership-ID': 'mem-primary',
        'X-User-ID': 'user-1',
      },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/profile/user-1/c/char-1');
  });
});
