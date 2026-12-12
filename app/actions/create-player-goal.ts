import { data } from 'react-router';
import { getAuth } from '~/.server/auth';
import { loadPlayerGoals } from '~/.server/player-goals';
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

  const before = await loadPlayerGoals(request, userId, characterId);
  if (!before) {
    return data(
      {
        error:
          'Could not check your current goals. Try again once your goals are available.',
      },
      502,
    );
  }
  const suggestion = before.suggestions.find((goal) => goal.type === type);
  const target = body.target ?? suggestion?.target;
  const window = body.window ?? suggestion?.window;
  if (target === undefined || window === undefined) {
    return data(
      {
        error: 'This starter goal is no longer available. Choose another goal.',
      },
      409,
    );
  }
  const matchesTarget = (goal: (typeof before.goals)[number]) =>
    goal.type === type && goal.target === target && goal.window === window;
  if (
    before.goals.some((goal) => goal.status === 'active' && matchesTarget(goal))
  ) {
    return { created: true };
  }

  const startedAt = Date.now();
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
  const status = result?.response?.status;
  if (status === undefined || status >= 500) {
    const after = await loadPlayerGoals(request, userId, characterId);
    const knownIds = new Set(before.goals.map((goal) => goal.id));
    if (
      after?.goals.some(
        (goal) =>
          !knownIds.has(goal.id) &&
          goal.status !== 'abandoned' &&
          (matchesTarget(goal) ||
            (source === 'system' &&
              goal.source === source &&
              goal.type === type &&
              Number(goal.createdAt) >= startedAt - 1000)),
      )
    ) {
      return { created: true };
    }
    return data(
      {
        error:
          'Could not confirm that the goal was saved. Your current goals will be checked before any retry.',
      },
      502,
    );
  }
  if (status === 409) {
    return data({ error: 'You can have up to three active goals.' }, 409);
  }
  return data(
    {
      error: 'Could not create this goal. Try again or choose another target.',
    },
    502,
  );
}
