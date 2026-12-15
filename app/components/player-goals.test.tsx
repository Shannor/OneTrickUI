import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RouterContextProvider,
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as createPlayerGoalAction } from '~/actions/create-player-goal';
import { action as updatePlayerGoalAction } from '~/actions/update-player-goal';
import {
  type AuthResponse,
  type CharacterGoals,
  createCharacterGoal,
  listCharacterGoals,
  updateCharacterGoal,
} from '~/api';

import { PlayerGoals } from './player-goals';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    listCharacterGoals: vi.fn(),
    createCharacterGoal: vi.fn(),
    updateCharacterGoal: vi.fn(),
  };
});

const ownerAuth: AuthResponse = {
  id: 'owner',
  accessToken: 'owner-access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'owner-refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-primary',
  timestamp: new Date('2026-12-01T00:00:00Z'),
};

const goalData: CharacterGoals = {
  needsTrackedMatches: false,
  suggestions: [
    { type: 'rolling_kd', baselineValue: 0.88, target: 1, window: 20 },
  ],
  goals: [
    {
      id: 'active',
      type: 'rolling_win_rate',
      source: 'user',
      status: 'active',
      window: 20,
      target: 0.6,
      createdAt: new Date(),
      updatedAt: new Date(),
      progress: { matchesPlayed: 11, decidedMatches: 10, value: 0.5 },
    },
    {
      id: 'done',
      type: 'rolling_kd',
      source: 'user',
      status: 'completed',
      window: 20,
      target: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      completedAt: new Date(),
      progress: { matchesPlayed: 20, decidedMatches: 20, value: 1.17 },
    },
  ],
};

function renderGoals(type: string, recap = false, manageGoals = false) {
  let goals: CharacterGoals = {
    ...goalData,
    goals: goalData.goals.map((goal) => ({ ...goal })),
    suggestions: goalData.suggestions.map((suggestion) => ({ ...suggestion })),
  };

  vi.mocked(listCharacterGoals).mockImplementation(
    () =>
      Promise.resolve({
        data: goals,
        error: undefined,
        response: new Response(null, { status: 200 }),
      }) as ReturnType<typeof listCharacterGoals>,
  );

  vi.mocked(createCharacterGoal).mockImplementation(
    () =>
      Promise.resolve({
        data: { id: 'created-goal' },
        error: undefined,
        response: new Response(null, { status: 201 }),
      }) as ReturnType<typeof createCharacterGoal>,
  );

  vi.mocked(updateCharacterGoal).mockImplementation(async ({ body, path }) => {
    goals = {
      ...goals,
      goals: goals.goals.map((goal) => {
        if (goal.id !== path.goalId) return goal;
        if (body.target !== undefined) {
          return { ...goal, target: body.target };
        }
        if (body.status !== undefined) {
          return { ...goal, status: body.status };
        }
        return goal;
      }),
    };
    return {
      data: undefined,
      error: undefined,
      response: new Response(null, { status: 204 }),
    } as unknown as Awaited<ReturnType<typeof updateCharacterGoal>>;
  });

  const router = createMemoryRouter([
    {
      path: '/',
      HydrateFallback: () => null,
      loader: () => ({ goals: Promise.resolve(goals) }),
      Component: function GoalsPage() {
        const { goals: loadedGoals } = useLoaderData() as {
          goals: Promise<CharacterGoals>;
        };
        return (
          <>
            <div>Goals page ready</div>
            <PlayerGoals
              type={type}
              recap={recap}
              manageGoals={manageGoals}
              userId="owner"
              characterId="hunter"
              goals={loadedGoals}
            />
          </>
        );
      },
    },
    {
      path: '/action/goals/:userId/:characterId/:goalId',
      action: async ({ request, params }) => {
        request.headers.set('Cookie', '__auth_session=test');
        return updatePlayerGoalAction({
          request,
          params,
          context: new RouterContextProvider(),
          url: new URL(request.url),
          pattern: '/action/goals/:userId/:characterId/:goalId',
        } as unknown as Parameters<typeof updatePlayerGoalAction>[0]);
      },
    },
    {
      path: '/action/goals/:userId/:characterId',
      action: async ({ request, params }) => {
        request.headers.set('Cookie', '__auth_session=test');
        return createPlayerGoalAction({
          request,
          params,
          context: new RouterContextProvider(),
          url: new URL(request.url),
          pattern: '/action/goals/:userId/:characterId',
        } as unknown as Parameters<typeof createPlayerGoalAction>[0]);
      },
    },
  ]);

  render(<RouterProvider router={router} />);
  return {
    setGoals: (updated: CharacterGoals) => {
      goals = updated;
    },
  };
}

describe('PlayerGoals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(ownerAuth);
  });

  it('shows rolling progress, recorded completion, and the session action', async () => {
    renderGoals('owner');
    const progress = await screen.findByRole('progressbar', {
      name: 'Match window for Rolling win rate',
    });
    const row = within(progress.closest('li')!);
    expect(
      row.getByRole('heading', { name: 'Rolling win rate' }),
    ).toBeInTheDocument();
    expect(row.getByText('50%')).toBeInTheDocument();
    expect(row.getByText('60%')).toBeInTheDocument();
    expect(row.getByText('11 / 20 tracked matches')).toBeInTheDocument();
    expect(progress).toHaveAttribute('value', '11');
    expect(
      screen.getByText('Reached 1.17 rolling K/D over 20 matches'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Start Session' }),
    ).toBeInTheDocument();
  });

  it('labels recap progress as current character-wide progress', async () => {
    renderGoals('owner', true);
    expect(
      await screen.findByRole('heading', { name: 'Current character goals' }),
    ).toBeVisible();
    expect(
      screen.getByText(/across this character’s tracked Crucible matches/),
    ).toBeVisible();
    expect(
      screen.getByText('Reached 1.17 rolling K/D over 20 matches'),
    ).toBeVisible();
  });

  it('keeps the panel off viewer profiles', async () => {
    renderGoals('viewer', false, true);
    expect(await screen.findByText('Goals page ready')).toBeInTheDocument();
    await Promise.resolve();
    expect(
      screen.queryByRole('region', { name: 'Player Goals' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create a goal' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Manage/ }),
    ).not.toBeInTheDocument();
  });

  it('adopts a starter goal with a single click through the real create action', async () => {
    renderGoals('owner');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Adopt 1.00 rolling K/D goal',
      }),
    );

    await waitFor(() => {
      expect(createCharacterGoal).toHaveBeenCalledWith({
        path: { userId: 'owner', characterId: 'hunter' },
        body: { source: 'system', type: 'rolling_kd' },
        headers: {
          Authorization: 'Bearer owner-access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'owner',
        },
      });
    });
    expect(await screen.findByText('Goal added.')).toBeVisible();
  });

  it('offers a custom win-rate target in percent and converts it to a decimal via the real create action', async () => {
    renderGoals('owner');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Create a goal' }),
    );
    await user.selectOptions(
      screen.getByLabelText('Metric'),
      'rolling_win_rate',
    );
    await user.type(screen.getByLabelText('Target win rate (%)'), '65');
    await user.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() => {
      expect(createCharacterGoal).toHaveBeenCalledWith({
        path: { userId: 'owner', characterId: 'hunter' },
        body: {
          source: 'user',
          type: 'rolling_win_rate',
          target: 0.65,
          window: 20,
        },
        headers: {
          Authorization: 'Bearer owner-access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'owner',
        },
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows an error alert on rejected goal creation and allows retrying successfully', async () => {
    renderGoals('owner');
    vi.mocked(createCharacterGoal).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Max goals reached' },
      response: new Response(null, { status: 409 }),
    } as unknown as Awaited<ReturnType<typeof createCharacterGoal>>);

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Create a goal' }),
    );
    await user.type(screen.getByLabelText('Target K/D'), '1.5');
    await user.click(screen.getByRole('button', { name: 'Save goal' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You can have up to three active goals.',
    );
    expect(screen.getByRole('dialog')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Save goal' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(createCharacterGoal).toHaveBeenCalledTimes(2);
  });

  it('edits an active goal from Home through the real update action and shows saved progress', async () => {
    renderGoals('owner', false, true);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Manage rolling win rate goal at 60%',
      }),
    );
    const target = screen.getByRole('spinbutton', {
      name: 'Target win rate (%)',
    });
    expect(target).toHaveValue(60);
    await user.clear(target);
    await user.type(target, '75');
    await user.click(screen.getByRole('button', { name: 'Save target' }));

    await waitFor(() => {
      expect(updateCharacterGoal).toHaveBeenCalledWith({
        path: { userId: 'owner', characterId: 'hunter', goalId: 'active' },
        body: { target: 0.75 },
        headers: {
          Authorization: 'Bearer owner-access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'owner',
        },
      });
    });

    const manage = await screen.findByRole('button', {
      name: 'Manage rolling win rate goal at 75%',
    });
    expect(
      within(manage.closest('li')!).getByText('11 / 20 tracked matches'),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it.each([404, 409] as const)(
    'refreshes a stale active goal after a %s response from the real update action',
    async (status) => {
      const { setGoals } = renderGoals('owner', false, true);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', {
          name: 'Manage rolling win rate goal at 60%',
        }),
      );
      vi.mocked(updateCharacterGoal).mockResolvedValueOnce({
        data: undefined,
        error: { message: 'Goal no longer active' },
        response: new Response(null, { status }),
      } as unknown as Awaited<ReturnType<typeof updateCharacterGoal>>);

      await user.click(screen.getByRole('button', { name: 'Save target' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This goal is no longer available to update.',
      );
      expect(
        screen.queryByRole('button', { name: 'Save target' }),
      ).not.toBeInTheDocument();

      setGoals({ ...goalData, goals: goalData.goals.slice(1) });
      await user.click(screen.getByRole('button', { name: 'Refresh goals' }));
      await waitFor(() =>
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(),
      );
      expect(updateCharacterGoal).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps an active goal on a failed edit and abandons it only after confirmation', async () => {
    renderGoals('owner', false, true);
    vi.mocked(updateCharacterGoal).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Upstream failure' },
      response: new Response(null, { status: 502 }),
    } as unknown as Awaited<ReturnType<typeof updateCharacterGoal>>);

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Manage rolling win rate goal at 60%',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save target' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not confirm the goal update. Try again.',
    );
    expect(screen.getByRole('spinbutton')).toHaveValue(60);
    await user.click(screen.getByRole('button', { name: 'Abandon goal' }));
    expect(updateCharacterGoal).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('heading', { name: 'Abandon goal?' }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('spinbutton')).toHaveValue(60);
    await user.click(screen.getByRole('button', { name: 'Abandon goal' }));
    await user.click(screen.getByRole('button', { name: 'Confirm abandon' }));
    await waitFor(() =>
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(),
    );
    expect(updateCharacterGoal).toHaveBeenCalledTimes(2);
    expect(updateCharacterGoal).toHaveBeenLastCalledWith({
      path: { userId: 'owner', characterId: 'hunter', goalId: 'active' },
      body: { status: 'abandoned' },
      headers: {
        Authorization: 'Bearer owner-access-token',
        'X-Membership-ID': 'mem-primary',
        'X-User-ID': 'owner',
      },
    });
  });
});
