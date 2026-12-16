import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '~/components/ui/tooltip';
import {
  makeBaseItemInfo,
  makeGunStat,
  makeItemProperties,
  makeItemSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';

import { Armor, type ArmorProps } from './armor';

const baseArmorProps: ArmorProps = makeItemSnapshot({
  instanceId: 'inst-1',
  name: 'Cyberserpent Null Vest',
  itemHash: 1n,
  details: makeItemProperties({
    baseInfo: makeBaseItemInfo({
      name: 'Cyberserpent Null Vest',
      icon: '/base-vest.jpg',
      itemTypeDisplayName: 'Chest Armor',
      tierType: 5,
      tierTypeName: 'Legendary',
      styleBasicInfo: makeBaseItemInfo({
        name: 'Iron Companion Vest',
        icon: '/iron-companion-vest.jpg',
      }),
    }),
    stats: {
      1: makeGunStat({ hash: 1n, name: 'Health', value: 22n }),
    },
    perks: [],
    sockets: [
      makeSocket({
        plugHash: 10,
        name: 'Unflinching Kinetic Aim',
        description: 'Reduces flinching from incoming fire.',
        icon: '/mod.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Chest Armor Mod',
      }),
    ],
  }),
});

describe('Armor', () => {
  it('renders the transmog icon from styleBasicInfo while keeping the armor name', () => {
    render(
      <TooltipProvider>
        <Armor {...baseArmorProps} />
      </TooltipProvider>,
    );

    const img = screen.getByAltText('Cyberserpent Null Vest');
    expect(img).toHaveAttribute(
      'src',
      'https://www.bungie.net/iron-companion-vest.jpg',
    );
    expect(screen.getByText('Cyberserpent Null Vest')).toBeInTheDocument();
  });

  it('opens and closes armor stats tooltip on tap, and isolates nested mod socket taps', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Armor {...baseArmorProps} />
      </TooltipProvider>,
    );

    const buttons = screen.getAllByRole('button');
    const armorTrigger = buttons[0];
    const modSocketTrigger = buttons[1];

    expect(armorTrigger.tagName).toBe('BUTTON');
    expect(armorTrigger).not.toContainElement(modSocketTrigger);
    expect(screen.queryByText('Health')).not.toBeInTheDocument();

    await user.click(armorTrigger);
    expect(screen.getAllByText('Health').length).toBeGreaterThan(0);

    await user.click(armorTrigger);
    expect(screen.queryByText('Health')).not.toBeInTheDocument();

    armorTrigger.focus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByText('Health').length).toBeGreaterThan(0);

    await user.keyboard('{Enter}');
    expect(screen.queryByText('Health')).not.toBeInTheDocument();

    await user.click(modSocketTrigger);
    expect(
      screen.getAllByText('Unflinching Kinetic Aim').length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Health')).not.toBeInTheDocument();
  });

  it('marks Legendary and Exotic rarity states cleanly on armor items', () => {
    const { container, rerender } = render(
      <TooltipProvider>
        <Armor {...baseArmorProps} />
      </TooltipProvider>,
    );

    expect(
      container.querySelector('[data-rarity="legendary"]'),
    ).toBeInTheDocument();

    const exoticArmorProps: ArmorProps = {
      ...baseArmorProps,
      name: 'St0mp-EE5',
      details: {
        ...baseArmorProps.details,
        baseInfo: {
          ...baseArmorProps.details.baseInfo,
          name: 'St0mp-EE5',
          tierType: 6,
          tierTypeName: 'Exotic',
        },
      },
    };

    rerender(
      <TooltipProvider>
        <Armor {...exoticArmorProps} />
      </TooltipProvider>,
    );

    expect(
      container.querySelector('[data-rarity="exotic"]'),
    ).toBeInTheDocument();
  });
});
