import { redirect } from 'react-router';
import { getAuth } from '~/.server/auth';
import { saveFireteamMemberPreferences } from '~/.server/fireteam-preferences';
import { getRequestLogger } from '~/.server/logger';
import { startSession } from '~/api';
import { isFireteamRedirectPath } from '~/lib/fireteam-sessions';

import type { Route } from './+types/start-session';

export async function action({ request, context }: Route.ActionArgs) {
  const log = getRequestLogger(context);
  log.set({ action: 'startSession', route: 'actions/start-session' });
  const formData = await request.formData();
  const characterId = formData.get('characterId');
  const userId = formData.get('userId');
  const redirectTo = formData.get('redirectTo');
  const trackComp = formData.get('trackComp') === 'true';

  if (!characterId) {
    return { error: 'No character id' };
  }
  if (!userId) {
    return { error: 'No user id' };
  }
  const auth = await getAuth(request);
  if (!auth) {
    return { error: 'No auth token' };
  }

  const characterIdStr = characterId.toString();
  const userIdStr = userId.toString();
  const redirectToStr = redirectTo?.toString();

  log.set({
    user: { id: auth.id },
    session: {
      characterId: characterIdStr,
      targetUserId: userIdStr,
      trackComp,
    },
  });

  try {
    const { data, error } = await startSession({
      body: {
        characterId: characterIdStr,
        userId: userIdStr,
        trackComp,
      },
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        'X-Membership-ID': auth.primaryMembershipId || auth.membershipId,
        'X-User-ID': auth.id,
      },
    });
    if (error) {
      log.error('failed to start session', {
        session: {
          characterId: characterIdStr,
          targetUserId: userIdStr,
          error,
        },
      });
      return { error };
    }
    if (!data) {
      return { error: 'No data' };
    }

    const targetUserId = data.userId || userIdStr;
    const targetCharId = data.characterId || characterIdStr;
    const target =
      redirectToStr ||
      `/profile/${targetUserId}/c/${targetCharId}/sessions/${data.id}`;

    if (isFireteamRedirectPath(redirectToStr)) {
      const preferenceTargets = [
        { userId: targetUserId, characterId: targetCharId },
      ];
      if (userIdStr !== targetUserId) {
        preferenceTargets.push({
          userId: userIdStr,
          characterId: targetCharId,
        });
      }
      const headers = await saveFireteamMemberPreferences(
        request,
        preferenceTargets,
      );
      return redirect(target, { ...headers });
    }

    return redirect(target);
  } catch (err: unknown) {
    const errorMessage =
      err instanceof Error
        ? err.message
        : 'Failed to start session. Please try again.';
    log.error(err instanceof Error ? err : errorMessage, {
      session: {
        characterId: characterIdStr,
        targetUserId: userIdStr,
        trackComp,
      },
    });
    return { error: errorMessage };
  }
}
