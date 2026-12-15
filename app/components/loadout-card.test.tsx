import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CharacterSnapshot } from '~/api';
import { slimSnapshotForCard } from '~/hooks/use-loadout';
import {
  makeBaseItemInfo,
  makeGunStat,
  makeItemProperties,
  makeItemSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';

import { LoadoutCard } from './loadout-card';

const mockSnapshot: CharacterSnapshot = makeSnapshot({
  id: 'loadout-1',
  name: 'PvP Meta Loadout',
  description: 'Hand Cannon & Shotgun',
  createdAt: new Date('2024-01-01'),
  loadout: {
    3284755031: makeItemSnapshot({
      itemHash: 3284755031n,
      bucketHash: 3284755031n,
      name: 'Solar Hunter',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Solar Hunter',
          icon: '/solar.png',
          itemHash: 3284755031n,
          bucketHash: 3284755031n,
          tierType: 2,
          tierTypeName: 'Basic',
          itemTypeDisplayName: 'Subclass',
          itemTypeAndTierDisplayName: 'Basic Subclass',
        }),
        sockets: [
          makeSocket({
            itemTypeDisplayName: 'Super',
            isVisible: true,
            isEnabled: true,
            name: 'Golden Gun',
            icon: '/goldengun.png',
          }),
        ],
      }),
    }),
    1498876634: makeItemSnapshot({
      itemHash: 1498876634n,
      bucketHash: 1498876634n,
      name: 'Rose',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Rose',
          icon: '/rose.png',
          itemHash: 1498876634n,
          bucketHash: 1498876634n,
          tierTypeName: 'Legendary',
          itemTypeDisplayName: 'Hand Cannon',
        }),
      }),
    }),
    2465295065: makeItemSnapshot({
      itemHash: 2465295065n,
      bucketHash: 2465295065n,
      name: 'Matador 64',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Matador 64',
          icon: '/matador.png',
          itemHash: 2465295065n,
          bucketHash: 2465295065n,
          tierTypeName: 'Legendary',
          itemTypeDisplayName: 'Shotgun',
          itemTypeAndTierDisplayName: 'Legendary Shotgun',
        }),
      }),
    }),
    953998645: makeItemSnapshot({
      itemHash: 953998645n,
      bucketHash: 953998645n,
      name: 'Gjallarhorn',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Gjallarhorn',
          icon: '/gjallarhorn.png',
          itemHash: 953998645n,
          bucketHash: 953998645n,
          tierType: 6,
          tierTypeName: 'Exotic',
          itemTypeDisplayName: 'Rocket Launcher',
          itemTypeAndTierDisplayName: 'Exotic Rocket Launcher',
          styleBasicInfo: makeBaseItemInfo({
            name: 'Gjallarfoam',
            icon: '/gjallarfoam.png',
          }),
        }),
      }),
    }),
  },
});

const mockStats = {
  kd: { value: 1.85 },
  kda: { value: 2.35 },
  standing: { value: 0.65 },
};

describe('LoadoutCard', () => {
  it('renders loadout title, description, and stats summary correctly', () => {
    const handleClick = vi.fn();
    render(
      <LoadoutCard
        snapshot={mockSnapshot}
        stats={mockStats}
        gamesCount={20}
        onClick={handleClick}
      />,
    );

    const heading = screen.getByRole('heading', { name: 'PvP Meta Loadout' });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveClass(
      'text-lg',
      'font-bold',
      'tracking-tight',
      'sm:text-xl',
      'lg:text-2xl',
    );
    expect(heading).not.toHaveClass('text-2xl');
    expect(heading).not.toHaveClass('lg:text-3xl');
    expect(heading).not.toHaveClass('tracking-wide');

    const description = screen.getByText('Hand Cannon & Shotgun');
    expect(description).toBeInTheDocument();
    expect(description).toHaveClass('text-xs', 'sm:text-sm', 'lg:text-base');
    expect(screen.getByText('Solar Hunter')).toBeInTheDocument();

    expect(screen.getByText('Matches')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();

    expect(screen.getByText('Win Rate')).toBeInTheDocument();
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('Positive')).toBeInTheDocument();

    expect(screen.getByText('K/D')).toBeInTheDocument();
    expect(screen.getByText('1.85')).toBeInTheDocument();

    expect(screen.getByText('Efficiency')).toBeInTheDocument();
    expect(screen.getByText('2.35')).toBeInTheDocument();
  });

  it('caps compact LoadoutCard header typography at sm:text-xl without lg:text-2xl', () => {
    render(
      <LoadoutCard
        snapshot={mockSnapshot}
        stats={mockStats}
        gamesCount={20}
        compact
      />,
    );

    const heading = screen.getByRole('heading', { name: 'PvP Meta Loadout' });
    expect(heading).toHaveClass(
      'text-lg',
      'font-bold',
      'tracking-tight',
      'sm:text-xl',
    );
    expect(heading).not.toHaveClass('lg:text-2xl');
    expect(heading).not.toHaveClass('lg:text-3xl');
    expect(screen.getByText('Hand Cannon & Shotgun')).not.toHaveClass(
      'lg:text-base',
    );
  });

  it('renders gear items with weapon names and exotic status', () => {
    render(
      <LoadoutCard snapshot={mockSnapshot} stats={mockStats} gamesCount={10} />,
    );

    expect(screen.getByText('Gear & Weapons')).toBeInTheDocument();
    expect(screen.getByText('Rose')).toBeInTheDocument();
    expect(screen.getByText('Matador 64')).toBeInTheDocument();
    expect(screen.getByText('Gjallarhorn')).toBeInTheDocument();
    expect(screen.getByAltText('Rose')).toHaveAttribute(
      'src',
      'https://www.bungie.net/rose.png',
    );
    expect(screen.getByAltText('Gjallarhorn')).toHaveAttribute(
      'src',
      'https://www.bungie.net/gjallarfoam.png',
    );
  });

  it('triggers onClick handler when card is clicked', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(
      <LoadoutCard
        snapshot={mockSnapshot}
        stats={mockStats}
        gamesCount={5}
        onClick={handleClick}
      />,
    );

    const cardTitle = screen.getByText('PvP Meta Loadout');
    await user.click(cardTitle);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('opens weapon tooltip when tapping a gear pill without triggering card navigation', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    const snapshotWithWeaponStats: CharacterSnapshot = {
      ...mockSnapshot,
      loadout: {
        ...mockSnapshot.loadout,
        1498876634: {
          ...mockSnapshot.loadout[1498876634],
          details: {
            ...mockSnapshot.loadout[1498876634].details,
            stats: {
              1240592695: makeGunStat({
                hash: 1240592695n,
                name: 'Range',
                value: 72n,
              }),
            },
          },
        },
      },
    };

    render(
      <LoadoutCard
        snapshot={snapshotWithWeaponStats}
        stats={mockStats}
        gamesCount={5}
        onClick={handleClick}
      />,
    );

    const rosePill = screen.getByRole('button', { name: /rose/i });
    await user.click(rosePill);

    expect(handleClick).not.toHaveBeenCalled();
    expect(screen.getAllByText('Range').length).toBeGreaterThan(0);
  });

  it('renders No Set Bonus pill without a Set Bonuses label when armorSetBonuses is empty or undefined', () => {
    render(
      <LoadoutCard snapshot={mockSnapshot} stats={mockStats} gamesCount={5} />,
    );
    expect(screen.getByTestId('loadout-card-set-bonuses')).toBeInTheDocument();
    expect(screen.getByTestId('no-armor-set-bonus-pill')).toHaveTextContent(
      'No Set Bonus',
    );
    expect(screen.queryByText('Set Bonuses')).not.toBeInTheDocument();
  });

  it('renders compact set bonus pills with perk detail tooltips and stops card click propagation', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    const snapshotWithBonuses: CharacterSnapshot = {
      ...mockSnapshot,
      armorSetBonuses: [
        {
          setHash: 742845781n,
          setName: 'Cruel Electrum',
          activeCount: 2,
          activePerks: [
            {
              requiredSetCount: 2,
              hash: 2562518502n,
              name: 'Primary Survivor',
              description: 'Boosts Primary weapons when allies fall.',
              iconPath: '/icons/survivor.png',
            },
          ],
        },
        {
          setHash: 2618364783n,
          setName: 'Per Audacia',
          activeCount: 4,
          activePerks: [
            {
              requiredSetCount: 2,
              hash: 3091068916n,
              name: 'Primary Chain',
              description: 'Grants stacking mobility on Primary kills.',
              iconPath: '/icons/chain.png',
            },
            {
              requiredSetCount: 4,
              hash: 3091068917n,
              name: 'Sublime Transit',
              description: 'Enhances sprint speed and slide distance.',
              iconPath: '/icons/transit.png',
            },
          ],
        },
      ],
    };

    render(
      <LoadoutCard
        snapshot={snapshotWithBonuses}
        stats={mockStats}
        gamesCount={10}
        onClick={handleClick}
      />,
    );

    expect(screen.getByTestId('loadout-card-set-bonuses')).toBeInTheDocument();
    expect(
      screen.queryByTestId('no-armor-set-bonus-pill'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Set Bonuses')).not.toBeInTheDocument();
    const electrumPill = screen.getByTestId('armor-set-bonus-pill-742845781');
    const audaciaPill = screen.getByTestId('armor-set-bonus-pill-2618364783');
    expect(electrumPill).toHaveTextContent('Cruel Electrum');
    expect(electrumPill).toHaveTextContent('(2pc)');
    expect(audaciaPill).toHaveTextContent('Per Audacia');
    expect(audaciaPill).toHaveTextContent('(4pc)');

    await user.click(audaciaPill);
    expect(handleClick).not.toHaveBeenCalled();

    const primaryChainMatches = screen.getAllByText('Primary Chain');
    expect(primaryChainMatches.length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sublime Transit').length).toBeGreaterThan(0);

    await user.click(audaciaPill);
    expect(handleClick).not.toHaveBeenCalled();
    expect(screen.queryByText('Primary Chain')).not.toBeInTheDocument();

    await user.click(audaciaPill);
    await user.click(screen.getAllByText('Primary Chain')[0]);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('displays enhanced weapon status on LoadoutCard after slimSnapshotForCard', () => {
    const snapshotWithEnhancedWeapon: CharacterSnapshot = {
      ...mockSnapshot,
      loadout: {
        ...mockSnapshot.loadout,
        1498876634: {
          ...mockSnapshot.loadout[1498876634],
          details: {
            ...mockSnapshot.loadout[1498876634].details,
            sockets: [
              makeSocket({
                plugHash: 1001,
                name: 'Smallbore',
                description: 'Dual strength barrel.',
                icon: '/smallbore.png',
                isEnabled: true,
                isVisible: true,
                itemTypeDisplayName: 'Barrel',
              }),
              makeSocket({
                plugHash: 1002,
                name: 'Slideshot',
                description: 'Enhanced slideshot description.',
                icon: '/slideshot.png',
                isEnabled: true,
                isVisible: true,
                itemTypeDisplayName: 'Enhanced Trait',
                itemTypeTieredDisplayName: 'Common Enhanced Trait',
              }),
            ],
          },
        },
      },
    };

    render(
      <LoadoutCard
        snapshot={slimSnapshotForCard(snapshotWithEnhancedWeapon)}
        stats={mockStats}
        gamesCount={10}
      />,
    );

    const rosePill = screen.getByRole('button', { name: /rose/i });
    expect(rosePill).toHaveAttribute('data-enhanced', 'true');
    expect(screen.getByAltText('Rose')).toHaveClass(
      'border',
      'border-yellow-500',
    );
    expect(screen.getByAltText('Matador 64')).not.toHaveClass(
      'border-yellow-500',
    );
    expect(screen.queryByText('Enhanced')).not.toBeInTheDocument();
  });

  it('displays Exotic catalyst yellow border on LoadoutCard after slimSnapshotForCard', () => {
    const snapshotWithCatalyst: CharacterSnapshot = {
      ...mockSnapshot,
      loadout: {
        ...mockSnapshot.loadout,
        953998645: {
          ...mockSnapshot.loadout[953998645],
          details: {
            ...mockSnapshot.loadout[953998645].details,
            sockets: [
              makeSocket({
                plugHash: 1498917124,
                name: 'Empty Catalyst Socket',
                description: 'Insert a catalyst.',
                icon: '/empty.png',
                isEnabled: true,
                isVisible: true,
                itemTypeDisplayName: '',
              }),
            ],
          },
        },
        1498876634: {
          ...mockSnapshot.loadout[1498876634],
          details: {
            ...mockSnapshot.loadout[1498876634].details,
            baseInfo: {
              ...mockSnapshot.loadout[1498876634].details.baseInfo,
              name: 'Ace of Spades',
              tierType: 6,
              tierTypeName: 'Exotic',
            },
            sockets: [
              makeSocket({
                plugHash: 3947093900,
                name: 'Ace of Spades Catalyst',
                description: 'Upgrades Firefly.',
                icon: '/ace-catalyst.png',
                isEnabled: true,
                isVisible: true,
                itemTypeDisplayName: '',
              }),
            ],
          },
        },
      },
    };

    render(
      <LoadoutCard
        snapshot={slimSnapshotForCard(snapshotWithCatalyst)}
        stats={mockStats}
        gamesCount={10}
      />,
    );

    const acePill = screen.getByRole('button', { name: /ace of spades/i });
    expect(acePill).toHaveAttribute('data-catalyst', 'active');
    expect(screen.getByAltText('Ace of Spades')).toHaveClass(
      'border',
      'border-yellow-500',
    );
    expect(screen.queryByText('Catalyst')).not.toBeInTheDocument();

    const ghornPill = screen.getByRole('button', { name: /gjallarhorn/i });
    expect(ghornPill).toHaveAttribute('data-catalyst', 'empty');
    expect(screen.getByAltText('Gjallarhorn')).not.toHaveClass(
      'border-yellow-500',
    );
    expect(screen.queryByText('No Catalyst')).not.toBeInTheDocument();
  });
});
