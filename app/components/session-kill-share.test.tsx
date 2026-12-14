import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SessionKillShare } from './session-kill-share';

const breakdown = {
  totalKills: 100,
  weapons: [
    {
      name: 'The Jade Rabbit',
      icon: '/img/rabbit.png',
      kills: 30,
      precisionKills: 18,
      tierType: 6,
    },
    { name: 'Rose', kills: 20, tierType: 5 },
  ],
  otherWeaponKills: 15,
  abilityKills: 35,
};

describe('SessionKillShare', () => {
  it('opens from hover and shows the count, share, and precision for each applicable row', async () => {
    render(<SessionKillShare breakdown={breakdown}>100</SessionKillShare>);

    await userEvent
      .setup()
      .hover(screen.getByRole('button', { name: /weapon kill breakdown/i }));
    const dialog = within(
      screen.getByRole('dialog', { name: 'Weapon kill breakdown' }),
    );
    expect(dialog.getByText('The Jade Rabbit')).toHaveClass(
      'font-sans',
      'text-yellow-700',
    );
    expect(dialog.getByText('Rose')).toHaveClass(
      'font-sans',
      'text-purple-700',
    );
    expect(dialog.getByText('30 of 100 kills (30%)')).toBeInTheDocument();
    expect(dialog.getByText('60% crit')).toBeInTheDocument();
    expect(dialog.getByText('Other Weapons')).toBeInTheDocument();
    expect(dialog.getByText('15 of 100 kills (15%)')).toBeInTheDocument();
    expect(dialog.getByText('Abilities / Other')).toBeInTheDocument();
    expect(dialog.getByText('35 of 100 kills (35%)')).toBeInTheDocument();
  });

  it('supports keyboard activation and Escape without triggering the surrounding card', async () => {
    const user = userEvent.setup();
    const openSession = vi.fn();
    render(
      <div onClick={openSession}>
        <SessionKillShare breakdown={breakdown}>100</SessionKillShare>
      </div>,
    );

    await user.tab();
    const trigger = screen.getByRole('button', {
      name: /weapon kill breakdown/i,
    });
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(openSession).not.toHaveBeenCalled();
  });

  it('renders a plain value when a breakdown is unavailable', () => {
    render(<SessionKillShare>0</SessionKillShare>);
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
