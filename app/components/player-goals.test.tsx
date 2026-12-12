import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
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

function renderGoals(type: string, recap = false) {
  const received = vi.fn();
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <PlayerGoals
          type={type}
          recap={recap}
          userId="owner"
          characterId="hunter"
          goals={Promise.resolve(goalData)}
        />
      ),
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
  return received;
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
    renderGoals('viewer');
    expect(
      screen.queryByRole('region', { name: 'Player Goals' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Create a goal' }),
    ).not.toBeInTheDocument();
  });

  it('adopts a starter goal with a single click', async () => {
    const received = renderGoals('owner');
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
    const received = renderGoals('owner');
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
});
