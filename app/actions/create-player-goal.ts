import { data } from 'react-router';
import { getAuth } from '~/.server/auth';
import { type CreatePlayerGoal, createCharacterGoal } from '~/api';

import type { Route } from './+types/create-player-goal';

export async function action({ request, params }: Route.ActionArgs) {
  const { userId, characterId } = params;
  const auth = await getAuth(request);
  if (!auth || auth.id !== userId) {
    return data({ error: 'Only the profile owner can create goals.' }, 403);
  }

  const form = await request.formData();
  const type = form.get('type');
  const source = form.get('source');
  if (
    (type !== 'rolling_kd' && type !== 'rolling_win_rate') ||
    (source !== 'system' && source !== 'user')
  ) {
    return data({ error: 'Choose a supported goal type.' }, 400);
  }

  const body: CreatePlayerGoal = { type, source };
  if (source === 'user') {
    const window = Number(form.get('window'));
    const input = Number(form.get('target'));
    const target = type === 'rolling_win_rate' ? input / 100 : input;

    if (!Number.isInteger(window) || window < 1 || window > 50) {
      return data({ error: 'Enter a window of 1 to 50 matches.' }, 400);
    }
    if (
      !Number.isFinite(target) ||
      target <= 0 ||
      (type === 'rolling_win_rate' && target > 1)
    ) {
      return data(
        {
          error:
            type === 'rolling_win_rate'
              ? 'Enter a win rate greater than 0% and up to 100%.'
              : 'Enter a K/D target greater than zero.',
        },
        400,
      );
    }

    body.window = window;
    body.target = target;
  }

  const result = await createCharacterGoal({
    body,
    path: { userId, characterId },
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'X-Membership-ID': auth.primaryMembershipId,
      'X-User-ID': auth.id,
    },
  }).catch(() => undefined);

  if (result?.data) return { created: true };
  if (result?.response.status === 409) {
    return data({ error: 'You can have up to three active goals.' }, 409);
  }
  return data(
    {
      error: 'Could not create this goal. Try again or choose another target.',
    },
    502,
  );
}
