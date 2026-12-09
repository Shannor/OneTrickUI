import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { SessionCardTopWeapons } from './session-card';

it('styles known weapon rarities and keeps legacy weapon names neutral', () => {
  render(
    <SessionCardTopWeapons
      weapons={[
        { name: 'Rose', tierType: 5, kills: 25 },
        { name: 'Ace of Spades', tierTypeName: 'Exotic', kills: 12 },
        { name: 'Matador 64', kills: 8 },
      ]}
    />,
  );

  expect(screen.getByText('Rose')).toHaveClass(
    'font-sans',
    'text-purple-700',
    'dark:text-purple-400',
  );
  expect(screen.getByText('Ace of Spades')).toHaveClass(
    'font-sans',
    'text-yellow-700',
    'dark:text-yellow-400',
  );
  const legacyWeapon = screen.getByText('Matador 64');
  expect(legacyWeapon).toHaveClass('font-sans');
  expect(legacyWeapon).not.toHaveClass('text-purple-700');
  expect(legacyWeapon).not.toHaveClass('text-yellow-700');
  expect(screen.getByText('(25)')).toBeInTheDocument();
});
