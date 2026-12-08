import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { SessionLoadout } from '~/api';

import { CondensedLoadout } from './condensed-loadout';

describe('CondensedLoadout', () => {
  const mockLoadout: SessionLoadout = {
    id: 'snap-1',
    characterId: 'char-1',
    name: 'PvP Setup',
    stats: [
      { name: 'Mobility', value: 80 },
      { name: 'Resilience', value: 100 },
    ],
    subclass: { name: 'Solar Hunter', itemHash: 123n },
    weapons: [
      {
        name: 'Rose',
        itemHash: 234n,
        bucketHash: 1498876634n,
        instanceId: 'weapon-1',
        isEnhanced: true,
        catalystState: 'none',
        tierType: 5,
        sockets: [
          {
            name: 'Opening Shot',
            plugHash: 10,
            description: 'Improves the first shot',
            itemTypeDisplayName: 'Trait',
            isVisible: true,
            isEnabled: true,
          },
        ],
      },
    ],
  };

  it('renders class stats in condensed view', () => {
    render(<CondensedLoadout loadout={mockLoadout} />);

    expect(screen.getByText('Mobility')).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('Resilience')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('renders the projected subclass and expands the projected weapon sockets', async () => {
    const user = userEvent.setup();
    render(<CondensedLoadout loadout={mockLoadout} />);

    expect(screen.getByText('Solar Hunter')).toBeInTheDocument();
    const weapon = screen.getByRole('button', { name: /Rose/ });
    expect(weapon.closest('[data-enhanced]')).toHaveAttribute(
      'data-enhanced',
      'true',
    );
    await user.click(weapon);
    expect(weapon).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});
