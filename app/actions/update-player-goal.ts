import { data } from 'react-router';
import { getAuth } from '~/.server/auth';
import { loadPlayerGoals } from '~/.server/player-goals';
import { type UpdatePlayerGoal, updateCharacterGoal } from '~/api';

import type { Route } from './+types/update-player-goal';

function unavailableGoal(status: 404 | 409) {
  return data(
    {
      error: 'This goal is no longer available to update.',
      refreshGoals: true,
    },
    status,
  );
}

export async function action({ request, params }: Route.ActionArgs) {
  const { userId, characterId, goalId } = params;
  const auth = await getAuth(request);
  if (auth?.id !== userId) {
    return data({ error: 'Only the profile owner can manage goals.' }, 403);
  }

  const form = await request.formData();
  const intent = form.get('intent');
  if (intent !== 'edit' && intent !== 'abandon') {
    return data({ error: 'Choose a goal action.' }, 400);
  }

  const overview = await loadPlayerGoals(request, userId, characterId);
  if (!overview) {
    return data({ error: 'Could not load your goals. Try again.' }, 502);
  }
  const goal = overview.goals.find((item) => item.id === goalId);
  if (!goal) return unavailableGoal(404);
  if (intent === 'abandon' && goal.status === 'abandoned') {
    return { updated: true };
  }
  if (goal.status !== 'active') {
    return unavailableGoal(409);
  }

  let body: UpdatePlayerGoal = { status: 'abandoned' };
  if (intent === 'edit') {
    const input = form.get('target');
    const value = typeof input === 'string' ? Number(input) : NaN;
    const winRate = goal.type === 'rolling_win_rate';
    if (!Number.isFinite(value) || value <= 0 || (winRate && value > 100)) {
      return data(
        {
          error: winRate
            ? 'Enter a win rate greater than 0% and up to 100%.'
            : 'Enter a K/D target greater than zero.',
        },
        400,
      );
    }
    body = { target: winRate ? value / 100 : value };
  }

  const result = await updateCharacterGoal({
    path: { userId, characterId, goalId },
    body,
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'X-Membership-ID': auth.primaryMembershipId,
      'X-User-ID': auth.id,
    },
  }).catch(() => undefined);

  const status = result?.response?.status;
  if (status === 204) return { updated: true };
  if (status === 404 || status === 409) {
    return unavailableGoal(status);
  }
  return data({ error: 'Could not confirm the goal update. Try again.' }, 502);
}
