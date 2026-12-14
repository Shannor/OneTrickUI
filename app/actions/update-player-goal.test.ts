import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { loadPlayerGoals } from '~/.server/player-goals';
import { type PlayerGoal, updateCharacterGoal } from '~/api';

import { action } from './update-player-goal';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/.server/player-goals', () => ({ loadPlayerGoals: vi.fn() }));
vi.mock('~/api', () => ({ updateCharacterGoal: vi.fn() }));

const goal: PlayerGoal = {
  id: 'active-goal',
  type: 'rolling_win_rate',
  source: 'system',
  status: 'active',
  window: 20,
  target: 0.6,
  createdAt: new Date(),
  updatedAt: new Date(),
  progress: { matchesPlayed: 10, decidedMatches: 10, value: 0.5 },
};

function setGoal(item: PlayerGoal) {
  vi.mocked(loadPlayerGoals).mockResolvedValue({
    goals: [item],
    suggestions: [],
    needsTrackedMatches: false,
  });
}

function submit(fields: Record<string, string>) {
  return action({
    request: new Request(
      'https://example.com/action/goals/owner/hunter/active-goal',
      {
        method: 'POST',
        body: new URLSearchParams(fields),
      },
    ),
    params: { userId: 'owner', characterId: 'hunter', goalId: goal.id },
  } as Parameters<typeof action>[0]);
}

describe('update player goal action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAuth).mockResolvedValue({
      id: 'owner',
      accessToken: 'test-token',
      primaryMembershipId: 'membership',
    } as NonNullable<Awaited<ReturnType<typeof getAuth>>>);
    vi.mocked(updateCharacterGoal).mockResolvedValue({
      response: new Response(null, { status: 204 }),
    } as Awaited<ReturnType<typeof updateCharacterGoal>>);
    setGoal(goal);
  });

  it('rejects a different signed-in player before looking up goals', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({ id: 'viewer' } as NonNullable<
      Awaited<ReturnType<typeof getAuth>>
    >);
    expect(await submit({ intent: 'abandon' })).toMatchObject({
      init: { status: 403 },
    });
    expect(loadPlayerGoals).not.toHaveBeenCalled();
    expect(updateCharacterGoal).not.toHaveBeenCalled();
  });

  it.each([
    ['rolling_kd', '1.2', 1.2],
    ['rolling_win_rate', '62.5', 0.625],
  ] as const)(
    'edits %s using the stored metric and preserves the match window',
    async (type, input, target) => {
      setGoal({ ...goal, type });
      expect(
        await submit({ intent: 'edit', target: input, window: '1' }),
      ).toEqual({ updated: true });
      expect(updateCharacterGoal).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { userId: 'owner', characterId: 'hunter', goalId: goal.id },
          body: { target },
        }),
      );
    },
  );

  it.each(['0', '101', 'Infinity', 'invalid'])(
    'rejects an invalid win-rate target %s',
    async (target) => {
      expect(await submit({ intent: 'edit', target })).toMatchObject({
        init: { status: 400 },
      });
      expect(updateCharacterGoal).not.toHaveBeenCalled();
    },
  );

  it('abandons the active goal using its status update', async () => {
    expect(await submit({ intent: 'abandon' })).toEqual({ updated: true });
    expect(updateCharacterGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { status: 'abandoned' },
      }),
    );
  });

  it.each([
    ['missing', 404, []],
    ['closed', 409, [{ ...goal, status: 'completed' }]],
  ] satisfies [string, number, PlayerGoal[]][])(
    'asks Home to refresh when the goal is already %s',
    async (_, status, goals) => {
      vi.mocked(loadPlayerGoals).mockResolvedValue({
        goals,
        suggestions: [],
        needsTrackedMatches: false,
      });
      expect(await submit({ intent: 'edit', target: '70' })).toMatchObject({
        init: { status },
        data: { refreshGoals: true },
      });
      expect(updateCharacterGoal).not.toHaveBeenCalled();
    },
  );

  it.each([404, 409])(
    'asks Home to refresh if an update races with a status change (%s)',
    async (status) => {
      vi.mocked(updateCharacterGoal).mockResolvedValueOnce({
        response: new Response(null, { status }),
      } as Awaited<ReturnType<typeof updateCharacterGoal>>);
      expect(await submit({ intent: 'edit', target: '70' })).toMatchObject({
        init: { status },
        data: { refreshGoals: true },
      });
    },
  );

  it('reports an unconfirmed update as an error', async () => {
    vi.mocked(updateCharacterGoal).mockRejectedValueOnce(new Error('offline'));
    expect(await submit({ intent: 'abandon' })).toMatchObject({
      init: { status: 502 },
      data: { error: 'Could not confirm the goal update. Try again.' },
    });
  });
});
