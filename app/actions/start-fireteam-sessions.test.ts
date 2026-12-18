import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type FireteamSessionResult, startFireteamSessions } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeActionArgs, makeFormRequest } from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';

import {
  MAX_FIRETEAM_SESSION_MEMBERS,
  action,
} from './start-fireteam-sessions';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  startFireteamSessions: vi.fn(),
}));

describe('start-fireteam-sessions action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an error when no members are provided', async () => {
    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      { members: '[]' },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'Select at least one fireteam member to start.',
    });
    expect(startFireteamSessions).not.toHaveBeenCalled();
  });

  it('rejects targets with expectedSessionId when characterId is omitted', async () => {
    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      {
        members: JSON.stringify([
          { userId: 'user-1', expectedSessionId: 'sess-existing' },
        ]),
      },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'Select at least one fireteam member to start.',
    });
    expect(startFireteamSessions).not.toHaveBeenCalled();
  });

  it('returns an error when member count exceeds MAX_FIRETEAM_SESSION_MEMBERS', async () => {
    const tooManyMembers = Array.from(
      { length: MAX_FIRETEAM_SESSION_MEMBERS + 1 },
      (_, index) => ({
        userId: `user-${index}`,
      }),
    );

    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      { members: JSON.stringify(tooManyMembers) },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: `You can start sessions for at most ${MAX_FIRETEAM_SESSION_MEMBERS} fireteam members at once.`,
    });
    expect(startFireteamSessions).not.toHaveBeenCalled();
  });

  it('returns an error when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      { members: JSON.stringify([{ userId: 'u1' }]) },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({ ok: false, error: 'No auth token' });
    expect(startFireteamSessions).not.toHaveBeenCalled();
  });

  it('returns API error message when POST /fireteam/sessions fails with 403', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-1',
      }),
    );

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Target user is not in your current fireteam',
        }),
        403,
      ),
    );

    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      {
        members: JSON.stringify([{ userId: 'user-2', characterId: 'char-2' }]),
      },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'Target user is not in your current fireteam',
    });
  });

  it('forwards HTTP 503 status and Retry-After header when Bungie throttles start resolution', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-1',
      }),
    );

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Destiny 2 servers are throttling requests',
          retryAfterSeconds: 10,
        }),
        503,
        { 'Retry-After': '15' },
      ),
    );

    const request = makeFormRequest(
      'http://localhost/action/start-fireteam-sessions',
      {
        members: JSON.stringify([{ userId: 'user-2' }]),
      },
    );

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'Destiny 2 servers are throttling requests',
      status: 503,
      retryAfterSeconds: 15,
    });
  });

  it('falls back to error.retryAfterSeconds on 503 when Retry-After header is absent, and omits it when neither is present', async () => {
    vi.mocked(getAuth).mockResolvedValue(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-1',
      }),
    );

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Destiny 2 servers are temporarily unavailable',
          retryAfterSeconds: 12,
        }),
        503,
      ),
    );

    const firstResult = await action(
      makeActionArgs({
        request: makeFormRequest(
          'http://localhost/action/start-fireteam-sessions',
          { members: JSON.stringify([{ userId: 'user-2' }]) },
        ),
      }),
    );
    expect(firstResult).toEqual({
      ok: false,
      error: 'Destiny 2 servers are temporarily unavailable',
      status: 503,
      retryAfterSeconds: 12,
    });

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Destiny 2 servers are temporarily unavailable',
        }),
        503,
      ),
    );

    const secondResult = await action(
      makeActionArgs({
        request: makeFormRequest(
          'http://localhost/action/start-fireteam-sessions',
          { members: JSON.stringify([{ userId: 'user-2' }]) },
        ),
      }),
    );
    expect(secondResult).toEqual({
      ok: false,
      error: 'Destiny 2 servers are temporarily unavailable',
      status: 503,
    });
  });

  it.each([
    'comp_tracking_enabled',
    'comp_tracking_already_enabled',
    'stale_session',
  ] as const)(
    'forwards mixed Auto, pinned, and explicit upgrade targets without writing cookies for outcome %s',
    async (outcome) => {
      vi.mocked(getAuth).mockResolvedValueOnce(
        makeAuthResponse({
          id: 'user-1',
          accessToken: 'token-abc',
          primaryMembershipId: 'mem-1',
        }),
      );

      const startedAt = new Date('2026-11-25T00:00:00.000Z');
      const backendResults: FireteamSessionResult[] = [
        {
          userId: 'user-1',
          characterId: 'char-1',
          outcome,
          session:
            outcome === 'stale_session'
              ? undefined
              : makeSession({
                  id: 'sess-existing',
                  userId: 'user-1',
                  characterId: 'char-1',
                  startedAt,
                  status: 'pending',
                  name: 'Existing Comp Session',
                  aggregateIds: ['g1'],
                  compTracking: { enabled: true },
                }),
        },
        {
          userId: 'user-2',
          characterId: 'char-2-resolved',
          outcome: 'started',
          session: makeSession({
            id: 'sess-new-2',
            userId: 'user-2',
            characterId: 'char-2-resolved',
            startedAt,
            status: 'pending',
            aggregateIds: [],
            compTracking: { enabled: true },
          }),
        },
        {
          userId: 'user-3',
          characterId: 'char-3',
          outcome: 'started',
          session: makeSession({
            id: 'sess-new-3',
            userId: 'user-3',
            characterId: 'char-3',
            startedAt,
            status: 'pending',
            aggregateIds: [],
            compTracking: { enabled: true },
          }),
        },
      ];

      vi.mocked(startFireteamSessions).mockResolvedValueOnce(
        apiOk({ results: backendResults }),
      );

      const request = makeFormRequest(
        'http://localhost/action/start-fireteam-sessions',
        {
          members: JSON.stringify([
            {
              userId: 'user-1',
              characterId: 'char-1',
              expectedSessionId: 'sess-existing',
            },
            { userId: 'user-2' },
            { userId: 'user-2' },
            { userId: 'user-3', characterId: 'char-3' },
          ]),
          trackComp: 'true',
        },
      );

      const result = await action(makeActionArgs({ request }));

      expect(startFireteamSessions).toHaveBeenCalledTimes(1);
      expect(startFireteamSessions).toHaveBeenCalledWith({
        body: {
          members: [
            {
              userId: 'user-1',
              characterId: 'char-1',
              expectedSessionId: 'sess-existing',
            },
            { userId: 'user-2' },
            { userId: 'user-3', characterId: 'char-3' },
          ],
          trackComp: true,
        },
        headers: {
          Authorization: 'Bearer token-abc',
          'X-Membership-ID': 'mem-1',
          'X-User-ID': 'user-1',
        },
      });

      expect(result).toEqual({
        ok: true,
        results: backendResults,
      });
    },
  );
});
