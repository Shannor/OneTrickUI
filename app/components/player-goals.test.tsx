import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RouterProvider,
  createMemoryRouter,
  data,
  useLoaderData,
} from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { CharacterGoals } from '~/api';

import { PlayerGoals } from './player-goals';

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
  const received = vi.fn();
  let goals = goalData;
  const update = vi.fn(async (form: FormData) => {
    const goal = goals.goals[0];
    if (form.get('intent') === 'edit') {
      goals = {
        ...goals,
        goals: [
          { ...goal, target: Number(form.get('target')) / 100 },
          ...goals.goals.slice(1),
        ],
      };
    } else {
      goals = {
        ...goals,
        goals: [{ ...goal, status: 'abandoned' }, ...goals.goals.slice(1)],
      };
    }
    return data<{ updated?: boolean; error?: string; refreshGoals?: boolean }>({
      updated: true,
    });
  });
  const router = createMemoryRouter([
    {
      path: '/',
      loader: () => ({ goals: Promise.resolve(goals) }),
      Component: function GoalsPage() {
        const { goals } = useLoaderData() as { goals: Promise<CharacterGoals> };
        return (
          <PlayerGoals
            type={type}
            recap={recap}
            manageGoals={manageGoals}
            userId="owner"
            characterId="hunter"
            goals={goals}
          />
        );
      },
    },
    {
      path: '/action/goals/owner/hunter/active',
      action: async ({ request }) => update(await request.formData()),
    },
    {
      path: '/action/goals/owner/hunter',
      action: async ({ request }) => {
        received(Object.fromEntries(await request.formData()));
        return { created: true };
      },
    },
  ]);
  render(<RouterProvider router={router} />);
  return {
    received,
    update,
    setGoals: (updated: CharacterGoals) => {
      goals = updated;
    },
  };
}

describe('PlayerGoals', () => {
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

  it('keeps the panel off viewer profiles', () => {
    renderGoals('viewer', false, true);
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

  it('adopts a starter goal with a single click', async () => {
    const { received } = renderGoals('owner');
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Adopt 1.00 rolling K/D goal',
      }),
    );
    expect(received).toHaveBeenCalledWith({
      source: 'system',
      type: 'rolling_kd',
    });
  });

  it('offers a custom win-rate target in percent', async () => {
    const { received } = renderGoals('owner');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create a goal' }),
    );
    await userEvent.selectOptions(
      screen.getByLabelText('Metric'),
      'rolling_win_rate',
    );
    await userEvent.type(screen.getByLabelText('Target win rate (%)'), '60');
    await userEvent.click(screen.getByRole('button', { name: 'Save goal' }));
    expect(received).toHaveBeenCalledWith({
      source: 'user',
      type: 'rolling_win_rate',
      target: '60',
      window: '20',
    });
  });

  it('edits an active goal from Home and shows saved progress', async () => {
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

  it.each([404, 409])(
    'refreshes a stale active goal after a %s response',
    async (status) => {
      const { update, setGoals } = renderGoals('owner', false, true);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', {
          name: 'Manage rolling win rate goal at 60%',
        }),
      );
      setGoals({ ...goalData, goals: goalData.goals.slice(1) });
      update.mockResolvedValueOnce(
        data(
          {
            error: 'This goal is no longer available to update.',
            refreshGoals: true,
          },
          status,
        ),
      );
      await user.click(screen.getByRole('button', { name: 'Save target' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This goal is no longer available to update.',
      );
      expect(
        screen.queryByRole('button', { name: 'Save target' }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Refresh goals' }));
      await waitFor(() =>
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(),
      );
      expect(update).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps an active goal on a failed edit and abandons it only after confirmation', async () => {
    const { update } = renderGoals('owner', false, true);
    update.mockResolvedValueOnce(data({ error: 'Could not save.' }, 502));
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Manage rolling win rate goal at 60%',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save target' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save.',
    );
    expect(screen.getByRole('spinbutton')).toHaveValue(60);
    await user.click(screen.getByRole('button', { name: 'Abandon goal' }));
    expect(update).toHaveBeenCalledTimes(1);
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
    expect(update).toHaveBeenCalledTimes(2);
  });
});
