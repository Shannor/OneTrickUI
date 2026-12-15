import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { SessionCardTopWeapons } from './session-card';

describe('SessionCardTopWeapons', () => {
  it('caps rendered weapons at three, shows kill counts and icons, and falls back for unnamed weapons', () => {
    render(
      <SessionCardTopWeapons
        weapons={[
          { name: 'Rose', tierType: 5, kills: 25, icon: '/rose.jpg' },
          { name: 'Ace of Spades', tierTypeName: 'Exotic', kills: 12 },
          { name: '', kills: 8 },
          { name: 'Fourth Weapon', kills: 3 },
        ]}
      />,
    );

    expect(screen.getByText('Top Guns')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rose/i })).toHaveTextContent(
      'Rose(25)',
    );
    expect(screen.getByRole('img', { name: 'Rose' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ace of Spades/i }),
    ).toHaveTextContent('Ace of Spades(12)');
    expect(screen.getByRole('button', { name: /Weapon/i })).toHaveTextContent(
      'Weapon(8)',
    );
    expect(screen.queryByText('Fourth Weapon')).not.toBeInTheDocument();
  });

  it('reveals kill breakdown tooltip when interacting with a weapon pill', async () => {
    const user = userEvent.setup();
    render(
      <SessionCardTopWeapons
        weapons={[{ name: 'Matador 64', kills: 14 }, { name: 'Hammerhead' }]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Matador 64/i }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Matador 64 - 14 Kills',
    );
  });
});
