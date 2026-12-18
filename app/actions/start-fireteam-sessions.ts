import { isRouteErrorResponse } from 'react-router';
import { getAuth } from '~/.server/auth';
import { handleDevMockBulkStart } from '~/.server/dev-fireteam-mock';
import { getRequestLogger } from '~/.server/logger';
import { type FireteamSessionMemberTarget, startFireteamSessions } from '~/api';
import {
  HTTP_SERVICE_UNAVAILABLE,
  type StartFireteamSessionsActionData,
  parseRetryAfterSeconds,
} from '~/lib/fireteam-sessions';

import type { Route } from './+types/start-fireteam-sessions';

export const MAX_FIRETEAM_SESSION_MEMBERS = 12;

function parseMemberTargets(
  rawMembers: FormDataEntryValue | null,
): FireteamSessionMemberTarget[] {
  if (typeof rawMembers !== 'string' || rawMembers.trim().length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawMembers);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const targets: FireteamSessionMemberTarget[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const userId =
        'userId' in item && typeof item.userId === 'string'
          ? item.userId.trim()
          : '';
      if (!userId) continue;

      const hasCharacterId =
        'characterId' in item && item.characterId !== undefined;
      const characterId =
        hasCharacterId && typeof item.characterId === 'string'
          ? item.characterId.trim()
          : undefined;
      if (hasCharacterId && !characterId) continue;

      const hasExpectedSessionId =
        'expectedSessionId' in item && item.expectedSessionId !== undefined;
      const expectedSessionId =
        hasExpectedSessionId && typeof item.expectedSessionId === 'string'
          ? item.expectedSessionId.trim()
          : undefined;
      if (hasExpectedSessionId && (!expectedSessionId || !characterId)) {
        continue;
      }

      const dedupeKey = `${userId}:${characterId ?? 'auto'}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      targets.push({
        userId,
        ...(characterId ? { characterId } : {}),
        ...(expectedSessionId ? { expectedSessionId } : {}),
      });
    }

    return targets;
  } catch {
    return [];
  }
}

function getApiErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim().length > 0) {
    return error;
  }
  if (error && typeof error === 'object') {
    if (
      'message' in error &&
      typeof error.message === 'string' &&
      error.message.trim().length > 0
    ) {
      return error.message;
    }
    if (
      'error' in error &&
      typeof error.error === 'string' &&
      error.error.trim().length > 0
    ) {
      return error.error;
    }
  }
  return 'Failed to start fireteam sessions. Please try again.';
}

export async function action({
  request,
  context,
}: Route.ActionArgs): Promise<StartFireteamSessionsActionData> {
  const log = getRequestLogger(context);
  log.set({
    action: 'startFireteamSessions',
    route: 'actions/start-fireteam-sessions',
  });

  const formData = await request.formData();
  const members = parseMemberTargets(formData.get('members'));
  const trackComp = formData.get('trackComp') === 'true';

  if (members.length === 0) {
    return {
      ok: false,
      error: 'Select at least one fireteam member to start.',
    };
  }
  if (members.length > MAX_FIRETEAM_SESSION_MEMBERS) {
    return {
      ok: false,
      error: `You can start sessions for at most ${MAX_FIRETEAM_SESSION_MEMBERS} fireteam members at once.`,
    };
  }

  if (import.meta.env.DEV) {
    const mockActionResult = handleDevMockBulkStart(
      formData,
      members,
      trackComp,
    );
    if (mockActionResult) {
      return mockActionResult;
    }
  }

  const auth = await getAuth(request);
  if (!auth) {
    return { ok: false, error: 'No auth token' };
  }

  log.set({
    user: { id: auth.id },
    fireteamBulkStart: {
      memberCount: members.length,
      trackComp,
    },
  });

  try {
    const {
      data: responseData,
      error,
      response,
    } = await startFireteamSessions({
      body: {
        members,
        trackComp,
      },
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        'X-Membership-ID': auth.primaryMembershipId || auth.membershipId,
        'X-User-ID': auth.id,
      },
    });

    if (error) {
      const errorMessage = getApiErrorMessage(error);
      const isServiceUnavailable =
        response?.status === HTTP_SERVICE_UNAVAILABLE;
      const retryAfterSeconds = isServiceUnavailable
        ? parseRetryAfterSeconds(error, response)
        : undefined;
      log.error('Failed to start fireteam sessions', {
        fireteamBulkStart: {
          memberCount: members.length,
          trackComp,
          status: response?.status,
          retryAfterSeconds,
          error: errorMessage,
        },
      });
      if (isServiceUnavailable) {
        return {
          ok: false,
          error: errorMessage,
          status: HTTP_SERVICE_UNAVAILABLE,
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
        };
      }
      return { ok: false, error: errorMessage };
    }

    if (!responseData?.results) {
      return { ok: false, error: 'No results returned from server.' };
    }

    const { results } = responseData;
    let startedCount = 0;
    let skippedCount = 0;
    for (const result of results) {
      if (result.outcome === 'started') {
        startedCount += 1;
      } else if (result.outcome === 'skipped_active') {
        skippedCount += 1;
      }
    }

    log.set({
      fireteamBulkStart: {
        memberCount: members.length,
        trackComp,
        startedCount,
        skippedCount,
      },
    });

    return { ok: true, results };
  } catch (err: unknown) {
    const errorMessage =
      err instanceof Error
        ? err.message
        : 'Failed to start fireteam sessions. Please try again.';
    log.error(err instanceof Error ? err : errorMessage, {
      fireteamBulkStart: {
        memberCount: members.length,
        trackComp,
      },
    });
    return {
      ok: false,
      error: errorMessage,
    };
  }
}

export async function clientAction({
  serverAction,
}: Route.ClientActionArgs): Promise<StartFireteamSessionsActionData> {
  try {
    return (await serverAction()) as StartFireteamSessionsActionData;
  } catch (err) {
    if (isRouteErrorResponse(err)) {
      const statusDetail = err.statusText
        ? `${err.status} ${err.statusText}`
        : String(err.status);
      return {
        ok: false,
        error: `Failed to start fireteam sessions (${statusDetail}). Please try again.`,
        ...(err.status === HTTP_SERVICE_UNAVAILABLE
          ? { status: HTTP_SERVICE_UNAVAILABLE }
          : {}),
      };
    }
    return {
      ok: false,
      error:
        'Network error while starting fireteam sessions. Please check your connection and try again.',
    };
  }
}
