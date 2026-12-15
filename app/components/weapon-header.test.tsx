import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '~/components/ui/tooltip';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeSocket,
} from '~/test/loadout-fixtures';

import { WeaponHeader } from './weapon-header';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

describe('WeaponHeader', () => {
  it('marks enhanced weapon state and opens tooltip without rendering an Enhanced badge', async () => {
    const user = userEvent.setup();
    const properties = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Rose',
        icon: '/rose.jpg',
      }),
      sockets: [
        makeSocket({
          plugHash: 2728416796,
          name: 'Enhancement 3',
          description: '',
          icon: '',
          isEnabled: true,
          isVisible: false,
          itemTypeDisplayName: '',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <WeaponHeader properties={properties} onlyIcon />
      </TooltipProvider>,
    );

    expect(container.firstElementChild).toHaveAttribute(
      'data-enhanced',
      'true',
    );
    expect(screen.getByAltText('Rose image')).toBeInTheDocument();

    const trigger = screen.getByRole('button');
    await user.click(trigger);

    expect(screen.getAllByText('Rose').length).toBeGreaterThan(0);
    expect(screen.queryByText('Enhanced')).not.toBeInTheDocument();
  });

  it('renders weapon title without enhanced or catalyst attributes for plain weapons', () => {
    const properties = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Ace of Spades',
        icon: '/ace.jpg',
      }),
      sockets: [],
    });

    const { container } = render(
      <TooltipProvider>
        <WeaponHeader properties={properties} />
      </TooltipProvider>,
    );

    expect(screen.getByText('Ace of Spades')).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveAttribute('data-enhanced');
    expect(container.firstElementChild).not.toHaveAttribute('data-catalyst');
  });

  it('marks active catalyst state for Exotic weapons without rendering a Catalyst badge', () => {
    const properties = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Ace of Spades',
        icon: '/ace.jpg',
        tierType: 6,
        tierTypeName: 'Exotic',
      }),
      sockets: [
        makeSocket({
          plugHash: 3947093900,
          name: 'Ace of Spades Catalyst',
          description: '',
          icon: '',
          isEnabled: true,
          isVisible: true,
          itemTypeDisplayName: '',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <WeaponHeader properties={properties} onlyIcon />
      </TooltipProvider>,
    );

    expect(container.firstElementChild).toHaveAttribute(
      'data-catalyst',
      'active',
    );
    expect(screen.queryByText('Catalyst')).not.toBeInTheDocument();
  });

  it('marks empty catalyst state when Exotic catalyst socket is empty', () => {
    const properties = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Truth',
        icon: '/truth.jpg',
        tierType: 6,
        tierTypeName: 'Exotic',
      }),
      sockets: [
        makeSocket({
          plugHash: 1498917124,
          name: 'Empty Catalyst Socket',
          description: '',
          icon: '',
          isEnabled: true,
          isVisible: true,
          itemTypeDisplayName: '',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <WeaponHeader properties={properties} />
      </TooltipProvider>,
    );

    expect(screen.getByText('Truth')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      'data-catalyst',
      'empty',
    );
    expect(screen.queryByText('No Catalyst')).not.toBeInTheDocument();
  });
});
