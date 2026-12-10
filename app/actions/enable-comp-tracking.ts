import { createError } from 'evlog';
import { data } from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  getDevMockFireteamMembers,
  parseDevFireteamMockScenario,
} from '~/.server/dev-fireteam-mock';
import { getRequestLogger } from '~/.server/logger';
import { enableSessionCompTracking } from '~/api';

import type { Route } from './+types/enable-comp-tracking';

export async function action({ request, context }: Route.ActionArgs) {
  const log = getRequestLogger(context);
  log.set({
    action: 'enableCompTracking',
    route: 'actions/enable-comp-tracking',
  });

  const formData = await request.formData();
  const sessionId = formData.get('sessionId');
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    return data({ error: 'A session is required.' }, { status: 400 });
  }

  log.set({ session: { id: sessionId } });
  const mockScenario = formData.get('mockScenario');
  if (mockScenario !== null) {
    const scenario =
      typeof mockScenario === 'string'
        ? parseDevFireteamMockScenario(mockScenario)
        : undefined;
    const isMockSession =
      scenario &&
      getDevMockFireteamMembers('all-active').some((member) =>
        member.activeSessions?.some(
          (session) => session.sessionId === sessionId,
        ),
      );
    if (!isMockSession) {
      return data(
        { error: 'The mock session could not be found.' },
        { status: 404 },
      );
    }
    log.set({ fireteam: { mockScenario: scenario } });
    return { mockEnabled: true };
  }

  const auth = await getAuth(request);
  if (!auth) {
    return data({ error: 'Sign in to track Competitive.' }, { status: 401 });
  }

  log.set({ user: { id: auth.id } });

  const membershipId = auth.primaryMembershipId || auth.membershipId;
  let status = 502;
  let sessionIsInactive = false;
  try {
    const result = await enableSessionCompTracking({
      path: { sessionId },
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        ...(membershipId ? { 'X-Membership-ID': membershipId } : {}),
        'X-User-ID': auth.id,
      },
    });
    if (result.data?.compTracking?.enabled) {
      return { enabled: true };
    }
    if (result.response.status >= 400) status = result.response.status;
    sessionIsInactive =
      status === 400 && result.error?.message === 'session is not active';
  } catch {
    log.set({ upstream: { transportFailed: true } });
  }

  const messages: Record<number, string> = {
    401: 'Sign in again to track Competitive.',
    403: 'Only the session owner or a current fireteam member can track Competitive.',
    404: 'This session could not be found.',
  };
  const message = sessionIsInactive
    ? 'This session is no longer active.'
    : (messages[status] ?? 'Could not enable Competitive tracking. Try again.');
  log.error(createError({ message, status }));
  return data({ error: message }, { status });
}
