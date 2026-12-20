import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { GearFilterOptions } from '~/lib/gear-filters';

import { GearFilterBar } from './gear-filter-bar';

const options: GearFilterOptions = {
  kinetic: {
    weapons: [
      {
        value: '1001',
        label: 'Rat King',
        icon: '/img/ratking.png',
        subtitle: 'Sidearm',
        tierType: 6,
        count: 14,
      },
      {
        value: '1002',
        label: 'Ace of Spades',
        icon: '/img/ace.png',
        subtitle: 'Hand Cannon',
        tierType: 6,
        count: 11,
      },
      {
        value: '1003',
        label: 'Rose',
        icon: '/img/rose.png',
        subtitle: 'Hand Cannon',
        tierType: 5,
        count: 8,
      },
      {
        value: '1004',
        label: 'The Jade Rabbit',
        icon: '/img/jade.png',
        subtitle: 'Scout Rifle',
        tierType: 6,
        count: 5,
      },
    ],
    weaponTypes: [
      { value: 'Hand Cannon', label: 'Hand Cannon', count: 19 },
      { value: 'Sidearm', label: 'Sidearm', count: 14 },
      { value: 'Scout Rifle', label: 'Scout Rifle', count: 5 },
    ],
  },
  energy: {
    weapons: [
      {
        value: '2001',
        label: 'Compact Defender',
        icon: '/img/compact.png',
        subtitle: 'Sidearm',
        tierType: 5,
        count: 9,
      },
      {
        value: '2002',
        label: 'Matador 64',
        icon: '/img/matador.png',
        subtitle: 'Shotgun',
        tierType: 5,
        count: 7,
      },
      {
        value: '2003',
        label: 'Ice Breaker',
        icon: '/img/icebreaker.png',
        subtitle: 'Sniper Rifle',
        tierType: 6,
        count: 6,
      },
    ],
    weaponTypes: [
      { value: 'Sidearm', label: 'Sidearm', count: 9 },
      { value: 'Shotgun', label: 'Shotgun', count: 7 },
      { value: 'Sniper Rifle', label: 'Sniper Rifle', count: 6 },
    ],
  },
  power: {
    weapons: [
      {
        value: '4001',
        label: 'Cataphract GL3',
        icon: '/img/cataphract.png',
        subtitle: 'Grenade Launcher',
        tierType: 5,
        count: 10,
      },
    ],
    weaponTypes: [
      { value: 'Grenade Launcher', label: 'Grenade Launcher', count: 10 },
    ],
  },
  exoticArmor: [
    {
      value: '3001',
      label: 'St0mp-EE5',
      icon: '/img/stompees.png',
      subtitle: 'Leg Armor',
      tierType: 6,
      count: 12,
    },
    {
      value: '3002',
      label: 'Ophidian Aspect',
      icon: '/img/ophidian.png',
      subtitle: 'Gauntlets',
      tierType: 6,
      count: 1,
    },
  ],
  traitPerks: [
    {
      value: 'Kill Clip',
      label: 'Kill Clip',
      subtitle: '2 weapons',
      icon: '/img/kill-clip.png',
      count: 9,
    },
    {
      value: 'Precision Instrument',
      label: 'Precision Instrument',
      icon: '/img/precision-instrument.png',
      count: 6,
    },
  ],
  weaponRolls: [
    {
      rollKey: 'inst-rose-a:1015611457,3161816588',
      traitPerks: [{ name: 'Slideshot' }, { name: 'Kill Clip' }],
    },
  ],
};

const emptyFilters = {
  kinetic: '',
  kineticType: '',
  energy: '',
  energyType: '',
  power: '',
  powerType: '',
  intrinsicFrame: '',
  exoticArmor: '',
  traitPerk: '',
  weaponRoll: '',
};

describe('GearFilterBar', () => {
  it('supports independent Kinetic, Energy, and Power searchable pickers', async () => {
    const user = userEvent.setup();
    const onKineticChange = vi.fn();
    const onEnergyTypeChange = vi.fn();
    const onPowerChange = vi.fn();

    render(
      <GearFilterBar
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

  it.each([
    ['match', 'matches'],
    ['loadout', 'loadouts'],
  ] as const)(
    'displays active selections and %s counts and supports clearing',
    async (unit, plural) => {
      const user = userEvent.setup();
      const onClearKinetic = vi.fn();
      const onExoticArmorChange = vi.fn();
      const onTraitPerkChange = vi.fn();
      const onClearWeaponRoll = vi.fn();
      const onClearFilters = vi.fn();

      render(
        <GearFilterBar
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
            intrinsicFrame: '',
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
          countUnit={unit}
          matchedCount={8}
          totalCount={24}
        />,
      );

      expect(screen.getByText(`8 of 24 ${plural}`)).toBeInTheDocument();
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

      await user.click(
        screen.getByRole('button', { name: 'Filter by Kinetic' }),
      );
      await user.click(screen.getByRole('option', { name: 'All Kinetic' }));
      expect(onClearKinetic).toHaveBeenCalledTimes(1);

      await user.click(
        screen.getByRole('button', { name: 'Filter by Exotic Armor' }),
      );
      const ophidian = screen.getByRole('option', { name: /Ophidian Aspect/i });
      expect(ophidian).toHaveTextContent(`1 ${unit}`);
      expect(
        screen.getByRole('option', { name: /St0mp-EE5/i }),
      ).toHaveTextContent(`12 ${plural}`);
      await user.click(ophidian);
      expect(onExoticArmorChange).toHaveBeenCalledWith('3002');

      await user.click(screen.getByRole('button', { name: /Clear gear/i }));
      expect(onClearFilters).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps Clear gear available when a filter has no options and hides the bar after clearing', async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();
    const emptySlot = {
      weapons: [],
      weaponTypes: [],
    };
    const props = {
      options: {
        kinetic: emptySlot,
        energy: emptySlot,
        power: emptySlot,
        exoticArmor: [],
        traitPerks: [],
      },
      onKineticChange: vi.fn(),
      onKineticTypeChange: vi.fn(),
      onClearKinetic: vi.fn(),
      onEnergyChange: vi.fn(),
      onEnergyTypeChange: vi.fn(),
      onClearEnergy: vi.fn(),
      onPowerChange: vi.fn(),
      onPowerTypeChange: vi.fn(),
      onClearPower: vi.fn(),
      onExoticArmorChange: vi.fn(),
      onTraitPerkChange: vi.fn(),
      onClearFilters,
    };
    const { rerender } = render(
      <GearFilterBar
        {...props}
        filters={{ ...emptyFilters, kinetic: '1001' }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Clear gear' }));
    expect(onClearFilters).toHaveBeenCalledOnce();

    rerender(<GearFilterBar {...props} filters={emptyFilters} />);
    expect(
      screen.queryByRole('group', { name: 'Gear filters' }),
    ).not.toBeInTheDocument();
  });
});
