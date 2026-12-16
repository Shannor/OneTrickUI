import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ComparedLoadout } from '~/api';

import { LoadoutGearComparison } from './loadout-gear-comparison';

const items: ComparedLoadout[] = ['First build', 'Second build'].map(
  (name) => ({
    snapshot: {
      id: name,
      name,
      userId: 'owner',
      characterId: 'hunter',
      hash: name,
      loadout: {},
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
      isFocused: false,
    },
    matchesPlayed: 0,
    kd: null,
    winRate: null,
  }),
);

describe('Loadout gear comparison', () => {
  it('starts collapsed and exposes the comparison from the labeled action', async () => {
    const user = userEvent.setup();
    render(<LoadoutGearComparison items={items} />);

    const action = screen
      .getByText('Compare gear and class stats')
      .closest('summary')!;
    const disclosure = action.closest('details');
    expect(disclosure).not.toHaveAttribute('open');

    await user.click(action);
    expect(disclosure).toHaveAttribute('open');
    expect(
      screen.getByRole('region', { name: 'Gear comparison builds' }),
    ).toBeVisible();
    expect(
      screen.getByRole('table', { name: 'Gear and class stats by loadout' }),
    ).toBeVisible();

    await user.click(action);
    expect(disclosure).not.toHaveAttribute('open');
  });
});
