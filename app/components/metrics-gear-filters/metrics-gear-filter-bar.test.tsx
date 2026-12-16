import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MetricsGearFilterOptions } from '~/lib/metrics-gear-filters';

import { MetricsGearFilterBar } from './metrics-gear-filter-bar';

const options: MetricsGearFilterOptions = {
  kinetic: {
    weapons: [
      {
        itemHash: '1001',
        name: 'Rat King',
        icon: '/img/ratking.png',
        itemTypeDisplayName: 'Sidearm',
        tierType: 6,
        slot: 'kinetic',
        matchCount: 14,
        kills: 160,
      },
      {
        itemHash: '1002',
        name: 'Ace of Spades',
        icon: '/img/ace.png',
        itemTypeDisplayName: 'Hand Cannon',
        tierType: 6,
        slot: 'kinetic',
        matchCount: 11,
        kills: 130,
      },
      {
        itemHash: '1003',
        name: 'Rose',
        icon: '/img/rose.png',
        itemTypeDisplayName: 'Hand Cannon',
        tierType: 5,
        slot: 'kinetic',
        matchCount: 8,
        kills: 70,
      },
      {
        itemHash: '1004',
        name: 'The Jade Rabbit',
        icon: '/img/jade.png',
        itemTypeDisplayName: 'Scout Rifle',
        tierType: 6,
        slot: 'kinetic',
        matchCount: 5,
        kills: 55,
      },
    ],
    weaponTypes: [
      { name: 'Hand Cannon', matchCount: 19 },
      { name: 'Sidearm', matchCount: 14 },
      { name: 'Scout Rifle', matchCount: 5 },
    ],
    weaponHashes: new Set(['1001', '1002', '1003', '1004']),
    weaponTypeNames: new Set(['Hand Cannon', 'Sidearm', 'Scout Rifle']),
  },
  energy: {
    weapons: [
      {
        itemHash: '2001',
        name: 'Compact Defender',
        icon: '/img/compact.png',
        itemTypeDisplayName: 'Sidearm',
        tierType: 5,
        slot: 'energy',
        matchCount: 9,
        kills: 82,
      },
      {
        itemHash: '2002',
        name: 'Matador 64',
        icon: '/img/matador.png',
        itemTypeDisplayName: 'Shotgun',
        tierType: 5,
        slot: 'energy',
        matchCount: 7,
        kills: 40,
      },
      {
        itemHash: '2003',
        name: 'Ice Breaker',
        icon: '/img/icebreaker.png',
        itemTypeDisplayName: 'Sniper Rifle',
        tierType: 6,
        slot: 'energy',
        matchCount: 6,
        kills: 45,
      },
    ],
    weaponTypes: [
      { name: 'Sidearm', matchCount: 9 },
      { name: 'Shotgun', matchCount: 7 },
      { name: 'Sniper Rifle', matchCount: 6 },
    ],
    weaponHashes: new Set(['2001', '2002', '2003']),
    weaponTypeNames: new Set(['Sidearm', 'Shotgun', 'Sniper Rifle']),
  },
  power: {
    weapons: [
      {
        itemHash: '4001',
        name: 'Cataphract GL3',
        icon: '/img/cataphract.png',
        itemTypeDisplayName: 'Grenade Launcher',
        tierType: 5,
        slot: 'power',
        matchCount: 10,
        kills: 18,
      },
    ],
    weaponTypes: [{ name: 'Grenade Launcher', matchCount: 10 }],
    weaponHashes: new Set(['4001']),
    weaponTypeNames: new Set(['Grenade Launcher']),
  },
  exoticArmor: [
    {
      itemHash: '3001',
      name: 'St0mp-EE5',
      icon: '/img/stompees.png',
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
      matchCount: 12,
    },
    {
      itemHash: '3002',
      name: 'Ophidian Aspect',
      icon: '/img/ophidian.png',
      itemTypeDisplayName: 'Gauntlets',
      tierType: 6,
      matchCount: 6,
    },
  ],
  exoticArmorHashes: new Set(['3001', '3002']),
  traitPerks: [
    {
      name: 'Kill Clip',
      icon: '/img/kill-clip.png',
      matchCount: 9,
      weaponCount: 2,
    },
    {
      name: 'Precision Instrument',
      icon: '/img/precision-instrument.png',
      matchCount: 6,
      weaponCount: 1,
    },
  ],
  traitPerkNames: new Set(['Kill Clip', 'Precision Instrument']),
  weaponRolls: [
    {
      rollKey: 'inst-rose-a:1015611457,3161816588',
      weaponHash: '1003',
      weaponName: 'Rose',
      slot: 'kinetic',
      traitPerks: [
        { hash: '3161816588', name: 'Slideshot', icon: '/img/slideshot.png' },
        { hash: '1015611457', name: 'Kill Clip', icon: '/img/kill-clip.png' },
      ],
      matchCount: 6,
    },
  ],
  weaponRollKeys: new Set(['inst-rose-a:1015611457,3161816588']),
};

const emptyFilters = {
  kinetic: '',
  kineticType: '',
  energy: '',
  energyType: '',
  power: '',
  powerType: '',
  exoticArmor: '',
  traitPerk: '',
  weaponRoll: '',
};

describe('MetricsGearFilterBar', () => {
  it('supports independent Kinetic, Energy, and Power searchable pickers', async () => {
    const user = userEvent.setup();
    const onKineticChange = vi.fn();
    const onEnergyTypeChange = vi.fn();
    const onPowerChange = vi.fn();

    render(
      <MetricsGearFilterBar
        options={options}
        filters={emptyFilters}
        onKineticChange={onKineticChange}
        onKineticTypeChange={vi.fn()}
        onClearKinetic={vi.fn()}
        onEnergyChange={vi.fn()}
        onEnergyTypeChange={onEnergyTypeChange}
        onClearEnergy={vi.fn()}
        onPowerChange={onPowerChange}
        onPowerTypeChange={vi.fn()}
        onClearPower={vi.fn()}
        onExoticArmorChange={vi.fn()}
        onTraitPerkChange={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));

    const kineticList = screen.getByRole('listbox', { name: 'Kinetic' });
    expect(within(kineticList).getByText('Rat King')).toBeInTheDocument();
    expect(within(kineticList).getByText('Rose')).toBeInTheDocument();

    await user.type(
      screen.getByRole('searchbox', {
        name: 'Search kinetic weapons or types...',
      }),
      'sidearm',
    );
    expect(
      within(kineticList).getByRole('group', { name: 'Weapon Types' }),
    ).toBeInTheDocument();
    expect(
      within(kineticList).getByRole('group', { name: 'Weapons' }),
    ).toBeInTheDocument();
    await user.click(
      within(kineticList).getByRole('option', { name: /Rat King/i }),
    );
    expect(onKineticChange).toHaveBeenCalledWith('1001');

    // Open Energy picker and pick a weapon type via the Types tab
    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    await user.click(screen.getByRole('button', { name: /Types \(/i }));
    await user.click(screen.getByRole('option', { name: /Shotgun/i }));
    expect(onEnergyTypeChange).toHaveBeenCalledWith('Shotgun');

    // Open Power picker and pick a Power weapon
    await user.click(screen.getByRole('button', { name: 'Filter by Power' }));
    await user.click(screen.getByRole('option', { name: /Cataphract GL3/i }));
    expect(onPowerChange).toHaveBeenCalledWith('4001');
  });

  it('displays active Kinetic, Energy, and Exotic selections and supports clearing', async () => {
    const user = userEvent.setup();
    const onClearKinetic = vi.fn();
    const onExoticArmorChange = vi.fn();
    const onTraitPerkChange = vi.fn();
    const onClearWeaponRoll = vi.fn();
    const onClearFilters = vi.fn();

    render(
      <MetricsGearFilterBar
        options={options}
        filters={{
          kinetic: '1001',
          kineticType: '',
          energy: '2002',
          energyType: '',
          power: '',
          powerType: '',
          exoticArmor: '3001',
          traitPerk: '',
          weaponRoll: 'inst-rose-a:1015611457,3161816588',
        }}
        onKineticChange={vi.fn()}
        onKineticTypeChange={vi.fn()}
        onClearKinetic={onClearKinetic}
        onEnergyChange={vi.fn()}
        onEnergyTypeChange={vi.fn()}
        onClearEnergy={vi.fn()}
        onPowerChange={vi.fn()}
        onPowerTypeChange={vi.fn()}
        onClearPower={vi.fn()}
        onExoticArmorChange={onExoticArmorChange}
        onTraitPerkChange={onTraitPerkChange}
        onClearWeaponRoll={onClearWeaponRoll}
        onClearFilters={onClearFilters}
        matchedCount={8}
        totalCount={24}
      />,
    );

    expect(screen.getByText('8 of 24 matches')).toBeInTheDocument();
    expect(screen.getByText('Rat King')).toBeInTheDocument();
    expect(screen.getByText('Matador 64')).toBeInTheDocument();
    expect(screen.getByText('St0mp-EE5')).toBeInTheDocument();
    expect(screen.getByText(/Slideshot \+ Kill Clip/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Clear selected roll' }),
    );
    expect(onClearWeaponRoll).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('button', { name: 'Filter by Trait Perk' }),
    );
    await user.click(screen.getByRole('option', { name: /Kill Clip/i }));
    expect(onTraitPerkChange).toHaveBeenCalledWith('Kill Clip');

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: 'All Kinetic' }));
    expect(onClearKinetic).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('button', { name: 'Filter by Exotic Armor' }),
    );
    await user.click(screen.getByRole('option', { name: /Ophidian Aspect/i }));
    expect(onExoticArmorChange).toHaveBeenCalledWith('3002');

    await user.click(screen.getByRole('button', { name: /Clear gear/i }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when no gear options exist in telemetry', () => {
    const emptySlot = {
      weapons: [],
      weaponTypes: [],
      weaponHashes: new Set<string>(),
      weaponTypeNames: new Set<string>(),
    };
    const { container } = render(
      <MetricsGearFilterBar
        options={{
          kinetic: emptySlot,
          energy: emptySlot,
          power: emptySlot,
          exoticArmor: [],
          exoticArmorHashes: new Set(),
          traitPerks: [],
          traitPerkNames: new Set(),
          weaponRolls: [],
          weaponRollKeys: new Set(),
        }}
        filters={emptyFilters}
        onKineticChange={vi.fn()}
        onKineticTypeChange={vi.fn()}
        onClearKinetic={vi.fn()}
        onEnergyChange={vi.fn()}
        onEnergyTypeChange={vi.fn()}
        onClearEnergy={vi.fn()}
        onPowerChange={vi.fn()}
        onPowerTypeChange={vi.fn()}
        onClearPower={vi.fn()}
        onExoticArmorChange={vi.fn()}
        onTraitPerkChange={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });
});
