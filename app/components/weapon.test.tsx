import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '~/components/ui/tooltip';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeSocket,
} from '~/test/loadout-fixtures';

import { Weapon } from './weapon';

const weaponProperties = makeItemProperties({
  baseInfo: makeBaseItemInfo({
    name: 'Ace of Spades',
    icon: '/ace.jpg',
    tierType: 6,
    tierTypeName: 'Exotic',
    itemTypeDisplayName: 'Hand Cannon',
  }),
  sockets: [
    makeSocket({
      plugHash: 1,
      name: 'Memento Mori',
      description: 'Reloading after a kill loads extra-damage bullets.',
      icon: '/perk.png',
      isVisible: true,
      isEnabled: true,
      itemTypeDisplayName: 'Intrinsic',
    }),
  ],
});

describe('Weapon (compact)', () => {
  it('renders a single accessible button header with aria-expanded and stops propagation when expandableSockets is true', async () => {
    const user = userEvent.setup();
    const onParentClick = vi.fn();

    render(
      <TooltipProvider>
        <div onClick={onParentClick}>
          <Weapon compact expandableSockets properties={weaponProperties} />
        </div>
      </TooltipProvider>,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);

    const toggleButton = buttons[0];
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggleButton);
    expect(onParentClick).not.toHaveBeenCalled();
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders a non-interactive header container when expandableSockets is false', () => {
    const { container } = render(
      <TooltipProvider>
        <Weapon
          compact
          expandableSockets={false}
          properties={weaponProperties}
        />
      </TooltipProvider>,
    );

    expect(
      screen.queryByRole('button', { name: /ace of spades/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Ace of Spades')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      'data-rarity',
      'exotic',
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-enhanced');
  });

  it('marks enhanced weapon state in compact mode without rendering an Enhanced badge', () => {
    const enhancedCompactWeapon = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Rose',
        icon: '/rose.jpg',
        tierTypeName: 'Legendary',
        itemTypeDisplayName: 'Hand Cannon',
      }),
      sockets: [
        makeSocket({
          plugHash: 2728416797,
          name: 'Enhancement 2',
          description: '',
          icon: '',
          isVisible: false,
          isEnabled: true,
          itemTypeDisplayName: '',
        }),
        makeSocket({
          plugHash: 201,
          name: 'Slideshot',
          description: 'Enhanced slideshot.',
          icon: '/slideshot.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Enhanced Trait',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <Weapon compact properties={enhancedCompactWeapon} />
      </TooltipProvider>,
    );

    expect(screen.getByText('Rose')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      'data-rarity',
      'legendary',
    );
    expect(container.firstElementChild).toHaveAttribute(
      'data-enhanced',
      'true',
    );
    expect(screen.queryByText('Enhanced')).not.toBeInTheDocument();
  });
});

describe('Weapon (full)', () => {
  it('marks enhanced weapons and enhanced sockets without rendering badges', () => {
    const enhancedFullWeapon = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: "Elsie's Rifle",
        icon: '/elsies.jpg',
        tierTypeName: 'Legendary',
        itemTypeDisplayName: 'Pulse Rifle',
      }),
      sockets: [
        makeSocket({
          plugHash: 101,
          name: 'High-Impact Frame',
          description: 'Slow-firing and high-damage.',
          icon: '/frame.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Enhanced Intrinsic',
        }),
        makeSocket({
          plugHash: 102,
          name: 'Zen Moment',
          description: 'Causing damage reduces recoil and flinch.',
          icon: '/zen.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Enhanced Trait',
        }),
        makeSocket({
          plugHash: 103,
          name: 'Arrowhead Brake',
          description: 'Greatly controls recoil.',
          icon: '/barrel.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Barrel',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <Weapon properties={enhancedFullWeapon} />
      </TooltipProvider>,
    );

    expect(screen.getByText("Elsie's Rifle")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      'data-enhanced',
      'true',
    );
    expect(
      container.querySelectorAll('button[data-enhanced="true"]'),
    ).toHaveLength(2);
    expect(screen.queryByText('Enhanced')).not.toBeInTheDocument();
  });

  it('does not mark enhanced or catalyst state for a plain weapon', () => {
    const { container } = render(
      <TooltipProvider>
        <Weapon properties={weaponProperties} />
      </TooltipProvider>,
    );

    expect(screen.getByText('Ace of Spades')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute(
      'data-rarity',
      'exotic',
    );
    expect(container.firstElementChild).not.toHaveAttribute('data-enhanced');
    expect(container.firstElementChild).not.toHaveAttribute('data-catalyst');
    expect(
      container.querySelectorAll('button[data-enhanced="true"]'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('button[data-catalyst="true"]'),
    ).toHaveLength(0);
  });

  it('marks active catalyst state and renders the Exotic catalyst socket even when itemTypeDisplayName is empty', () => {
    const exoticWithCatalyst = makeItemProperties({
      ...weaponProperties,
      sockets: [
        ...(weaponProperties.sockets ?? []),
        makeSocket({
          plugHash: 3947093900,
          name: 'Ace of Spades Catalyst',
          description:
            'Firefly deals more damage while Memento Mori is active.',
          icon: '/ace-catalyst.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: '',
        }),
      ],
    });

    const { container, unmount } = render(
      <TooltipProvider>
        <Weapon properties={exoticWithCatalyst} />
      </TooltipProvider>,
    );

    expect(container.firstElementChild).toHaveAttribute(
      'data-catalyst',
      'active',
    );
    expect(
      container.querySelectorAll('button[data-catalyst="true"]'),
    ).toHaveLength(1);
    expect(screen.queryByText('Catalyst')).not.toBeInTheDocument();

    unmount();

    const compactRender = render(
      <TooltipProvider>
        <Weapon compact defaultSocketsOpen properties={exoticWithCatalyst} />
      </TooltipProvider>,
    );

    expect(compactRender.container.firstElementChild).toHaveAttribute(
      'data-catalyst',
      'active',
    );
    expect(
      compactRender.container.querySelectorAll('button[data-catalyst="true"]'),
    ).toHaveLength(1);
  });

  it('marks empty catalyst state when an Exotic has an Empty Catalyst Socket', () => {
    const exoticWithEmptyCatalyst = makeItemProperties({
      baseInfo: makeBaseItemInfo({
        name: 'Truth',
        icon: '/truth.jpg',
        tierType: 6,
        tierTypeName: 'Exotic',
        itemTypeDisplayName: 'Rocket Launcher',
      }),
      sockets: [
        makeSocket({
          plugHash: 1498917124,
          name: 'Empty Catalyst Socket',
          description: '',
          icon: '/empty-catalyst.png',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: '',
        }),
      ],
    });

    const { container } = render(
      <TooltipProvider>
        <Weapon properties={exoticWithEmptyCatalyst} />
      </TooltipProvider>,
    );

    expect(
      container.querySelector('[data-catalyst="empty"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelectorAll('button[data-catalyst="true"]'),
    ).toHaveLength(0);
    expect(screen.queryByText('No Catalyst')).not.toBeInTheDocument();
  });
});
