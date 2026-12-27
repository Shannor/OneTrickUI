import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type {
  WeaponFrameGun,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';

import {
  MetricsWeaponFunnel,
  formatCount,
  formatWinRate,
  getWinRateTone,
} from './index';

const sampleTypes: WeaponTypeBreakdown[] = [
  {
    name: 'Hand Cannon',
    games: 10,
    wins: 6,
    kd: 1.4,
    frameGames: 10,
    frames: [
      {
        name: 'Aggressive Frame',
        games: 7,
        wins: 5,
        kd: 1.55,
        pairings: [],
        guns: [
          {
            slot: 'kinetic',
            itemHash: '1001',
            name: "Crimil's Dagger",
            tierType: 5,
            games: 4,
            wins: 3,
            kd: 1.7,
          },
          {
            slot: 'energy',
            itemHash: '1002',
            name: 'Igneous Hammer',
            tierType: 5,
            games: 1,
            wins: 1,
            kd: 1.5,
          },
          {
            slot: 'kinetic',
            itemHash: '1003',
            name: 'Sturm',
            tierType: 6,
            games: 1,
            wins: 1,
            kd: 1.4,
          },
          {
            slot: 'energy',
            itemHash: '',
            name: 'Unindexed Hand Cannon',
            games: 1,
            wins: 0,
            kd: 0.8,
          },
        ],
      },
    ],
  },
  {
    name: 'Shotgun',
    games: 12,
    wins: 5,
    kd: 1.15,
    frameGames: 12,
    frames: [
      {
        name: 'Precision Frame',
        games: 12,
        wins: 5,
        kd: 1.15,
        pairings: [],
        guns: [
          {
            slot: 'energy',
            itemHash: '2001',
            name: 'Matador 64',
            tierType: 5,
            games: 12,
            wins: 5,
            kd: 1.15,
          },
        ],
      },
    ],
  },
  {
    name: 'Trace Rifle',
    games: 2,
    wins: 1,
    kd: 1.0,
    frameGames: 0,
    frames: [],
  },
];

describe('funnel-stats helpers', () => {
  it('formats singular and plural counts', () => {
    expect(formatCount(1, 'frame')).toBe('1 frame');
    expect(formatCount(3, 'frame')).toBe('3 frames');
    expect(formatCount(2, 'match', 'matches')).toBe('2 matches');
  });

  it('formats win rate percentages and handles zero-game records', () => {
    expect(formatWinRate({ games: 0, wins: 0, kd: 0 })).toBe('0%');
    expect(formatWinRate({ games: 8, wins: 5, kd: 1.25 })).toBe('62.5%');
  });

  it('categorizes win-rate tones across high, low, neutral, and empty thresholds', () => {
    const emptyTone = getWinRateTone(0, 0);
    const highTone = getWinRateTone(20, 11);
    const neutralTone = getWinRateTone(20, 10);
    const lowTone = getWinRateTone(20, 8);

    expect(new Set([emptyTone, highTone, neutralTone, lowTone]).size).toBe(4);
  });
});

describe('MetricsWeaponFunnel', () => {
  it('returns null when no gun types have frames and no weaponType is selected', () => {
    const { container } = render(
      <MetricsWeaponFunnel
        types={[sampleTypes[2]]}
        selection={{ weaponType: '', frame: '' }}
        onChange={vi.fn()}
        onSelectGun={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('drills through Gun Type -> Frame -> Weapon, navigates breadcrumbs, and disables unindexed guns', async () => {
    const user = userEvent.setup();
    const onSelectGun = vi.fn<
      (gun: WeaponFrameGun, origin: MetricsWeaponFrameSelection) => void
    >();

    function FunnelHarness() {
      const [selection, setSelection] = useState<MetricsWeaponFrameSelection>({
        weaponType: '',
        frame: '',
      });
      return (
        <MetricsWeaponFunnel
          types={sampleTypes}
          selection={selection}
          onChange={setSelection}
          onSelectGun={onSelectGun}
        />
      );
    }

    render(<FunnelHarness />);

    const region = screen.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    const typeItems = within(region).getAllByRole('listitem');
    expect(typeItems).toHaveLength(2);
    expect(typeItems[0]).toHaveTextContent('Shotgun');
    expect(typeItems[1]).toHaveTextContent('Hand Cannon');

    await user.click(
      within(region).getByRole('button', { name: /Hand Cannon/i }),
    );
    expect(
      screen.getByRole('heading', { name: 'Choose a Hand Cannon frame' }),
    ).toBeVisible();
    expect(
      screen.getByText(/4 guns played \(Crimil's Dagger, Igneous Hammer, Sturm, \+1\)/),
    ).toBeVisible();

    await user.click(
      within(region).getByRole('button', { name: /Aggressive Frame/i }),
    );
    expect(
      screen.getByRole('heading', {
        name: 'Choose a weapon in Aggressive Frame',
      }),
    ).toBeVisible();

    const unindexedButton = within(region).getByRole('button', {
      name: /Unindexed Hand Cannon/i,
    });
    expect(unindexedButton).toBeDisabled();

    await user.click(
      within(region).getByRole('button', { name: /Crimil's Dagger/i }),
    );
    expect(onSelectGun).toHaveBeenCalledTimes(1);
    expect(onSelectGun).toHaveBeenCalledWith(
      expect.objectContaining({ itemHash: '1001', name: "Crimil's Dagger" }),
      { weaponType: 'Hand Cannon', frame: 'Aggressive Frame' },
    );

    const stepsNav = screen.getByRole('navigation', {
      name: 'Weapon discovery steps',
    });
    await user.click(
      within(stepsNav).getByRole('button', { name: '2. Aggressive Frame' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Choose a Hand Cannon frame' }),
    ).toBeVisible();

    await user.click(
      within(stepsNav).getByRole('button', { name: '1. Hand Cannon' }),
    );
    expect(
      screen.getByRole('heading', {
        name: 'Not sure what to view? Start with a gun type',
      }),
    ).toBeVisible();
  });

  it('shows an empty frame message when an explicitly selected weapon type has zero frames', () => {
    render(
      <MetricsWeaponFunnel
        types={[sampleTypes[2]]}
        selection={{ weaponType: 'Trace Rifle', frame: '' }}
        onChange={vi.fn()}
        onSelectGun={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        /No intrinsic frame data was recorded for Trace Rifle in the selected date range and game mode\./,
      ),
    ).toBeVisible();
  });
});
