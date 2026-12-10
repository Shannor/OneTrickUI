import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { getDevMockFireteamMembers } from '~/.server/dev-fireteam-mock';
import { enableSessionCompTracking } from '~/api';

import { action } from './enable-comp-tracking';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/api', () => ({ enableSessionCompTracking: vi.fn() }));

describe('enable Comp tracking action', () => {
  const runAction = (sessionId = 'session-1', mockScenario?: string) =>
    action({
      request: new Request('http://localhost/action/enable-comp-tracking', {
        method: 'POST',
        body: new URLSearchParams({
          sessionId,
          ...(mockScenario ? { mockScenario } : {}),
        }),
      }),
    } as Parameters<typeof action>[0]);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAuth).mockResolvedValue({
      id: 'viewer',
      accessToken: 'test-token',
      primaryMembershipId: 'membership',
    } as NonNullable<Awaited<ReturnType<typeof getAuth>>>);
  });

  it('enables tracking on the submitted session as the signed-in viewer', async () => {
    vi.mocked(enableSessionCompTracking).mockResolvedValue({
      data: { compTracking: { enabled: true } },
      response: new Response(null, { status: 200 }),
    } as Awaited<ReturnType<typeof enableSessionCompTracking>>);

    await expect(runAction()).resolves.toEqual({ enabled: true });
    expect(enableSessionCompTracking).toHaveBeenCalledWith({
      path: { sessionId: 'session-1' },
      headers: {
        Authorization: 'Bearer test-token',
        'X-Membership-ID': 'membership',
        'X-User-ID': 'viewer',
      },
    });
  });

  it('requires a session and an authenticated viewer before calling the API', async () => {
    await expect(runAction(' ')).resolves.toMatchObject({
      init: { status: 400 },
    });
    vi.mocked(getAuth).mockResolvedValue(undefined);
    await expect(runAction()).resolves.toMatchObject({ init: { status: 401 } });
    expect(enableSessionCompTracking).not.toHaveBeenCalled();
  });

  it('enables a known mock session without calling the backend', async () => {
    const session =
      getDevMockFireteamMembers('all-active')[1].activeSessions![0];
    await expect(runAction(session.sessionId, 'all-active')).resolves.toEqual({
      mockEnabled: true,
    });
    await expect(runAction('unknown', 'all-active')).resolves.toMatchObject({
      init: { status: 404 },
    });
    expect(enableSessionCompTracking).not.toHaveBeenCalled();
  });

  it.each([
    ['session is not active', 'This session is no longer active.'],
    ['invalid session ID', 'Could not enable Competitive tracking. Try again.'],
  ])('handles a 400 response for %s', async (message, expected) => {
    vi.mocked(enableSessionCompTracking).mockResolvedValue({
      error: { message },
      response: new Response(null, { status: 400 }),
    } as Awaited<ReturnType<typeof enableSessionCompTracking>>);

    await expect(runAction()).resolves.toMatchObject({
      init: { status: 400 },
      data: { error: expected },
    });
  });

  it('reports a rejected fireteam request', async () => {
    vi.mocked(enableSessionCompTracking).mockResolvedValue({
      response: new Response(null, { status: 403 }),
    } as Awaited<ReturnType<typeof enableSessionCompTracking>>);

    await expect(runAction()).resolves.toMatchObject({
      init: { status: 403 },
      data: { error: expect.stringMatching(/current fireteam member/i) },
    });
  });

  it('offers a retry when the API is unreachable', async () => {
    vi.mocked(enableSessionCompTracking).mockRejectedValue(
      new TypeError('fetch failed'),
    );
    await expect(runAction()).resolves.toMatchObject({
      init: { status: 502 },
      data: { error: expect.stringMatching(/try again/i) },
    });
  });
});
