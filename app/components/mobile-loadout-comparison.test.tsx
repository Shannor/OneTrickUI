import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ComparedLoadout, ItemSnapshot, Socket } from '~/api';
import { MobileLoadoutComparison } from '~/components/mobile-loadout-comparison';
import { EnergyBucket, KineticBucket } from '~/constants/hashes';
import { SUBCLASS_BUCKET } from '~/hooks/use-loadout';

function gear(name: string, hash: number, sockets?: Socket[]): ItemSnapshot {
  return {
    instanceId: String(hash),
    name,
    itemHash: BigInt(hash),
    details: {
      baseInfo: {
        name,
        instanceId: String(hash),
        itemHash: BigInt(hash),
        bucketHash: 0n,
        itemTypeDisplayName: '',
        itemTypeAndTierDisplayName: '',
        tierTypeName: '',
        tierType: 0,
      },
      perks: [],
      stats: {},
      sockets,
    },
  };
}

function subclass(name: string, plugHash: number) {
  return gear('Gunslinger', 10, [
    {
      name,
      plugHash,
      description: '',
      isVisible: true,
      isEnabled: true,
      itemTypeDisplayName: 'Solar Fragment',
    },
  ]);
}

function build(
  id: string,
  overrides: Partial<ComparedLoadout> = {},
): ComparedLoadout {
  return {
    snapshot: {
      id,
      name: `Build ${id}`,
      hash: id,
      userId: 'owner',
      characterId: 'hunter',
      createdAt: new Date('2026-12-01'),
      updatedAt: new Date('2026-12-01'),
      isFocused: false,
      stats: {
        health: {
          name: 'Health',
          value: 100,
          icon: '',
          hasIcon: false,
          description: '',
          statCategory: 0,
          aggregationType: 0,
        },
      },
      loadout: {
        [KineticBucket]: gear('Rose', 1),
        [EnergyBucket]: gear('Matador 64', 2),
        [SUBCLASS_BUCKET]: subclass('Ember of Torches', 101),
      },
    },
    matchesPlayed: 10,
    winRate: 0.5,
    kd: 1.24,
    ...overrides,
  };
}

describe('Mobile loadout comparison', () => {
  it('lets either side inspect the gear from any selected build', async () => {
    const user = userEvent.setup();
    const zeroMatches = build('C', {
      matchesPlayed: 0,
      winRate: null,
      kd: null,
    });
    render(
      <MobileLoadoutComparison items={[build('A'), build('B'), zeroMatches]} />,
    );

    const first = screen.getByRole('combobox', { name: 'First build' });
    const second = screen.getByRole('combobox', { name: 'Second build' });
    expect(first).toHaveValue('A');
    expect(second).toHaveValue('B');

    await user.selectOptions(second, 'C');

    expect(first).toHaveValue('A');
    expect(second).toHaveValue('C');
    expect(screen.getByText('Build C', { selector: 'span' })).toBeVisible();

    await user.selectOptions(first, 'C');
    expect(first).toHaveValue('C');
    expect(second).toHaveValue('A');

    await user.selectOptions(second, 'B');
    expect(first).toHaveValue('C');
    expect(second).toHaveValue('B');
  });

  it('shows same-subclass fragment changes and reveals matching gear and class stats on request', async () => {
    const user = userEvent.setup();
    const second = build('B');
    second.snapshot.loadout[SUBCLASS_BUCKET] = subclass(
      'Ember of Searing',
      102,
    );
    render(<MobileLoadoutComparison items={[build('A'), second]} />);

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Fragments Differ' }),
    ).toBeVisible();

    const matching = screen.getByText(/^Matching gear/);
    expect(matching.closest('details')).not.toHaveAttribute('open');
    await user.click(matching);
    expect(matching.closest('details')).toHaveAttribute('open');
    expect(screen.getAllByRole('button', { name: /Matador 64/ })).toHaveLength(
      2,
    );

    const classStats = screen.getByText('Class stats');
    expect(classStats.closest('details')).not.toHaveAttribute('open');
    await user.click(classStats);
    expect(classStats.closest('details')).toHaveAttribute('open');
    expect(screen.getAllByText('100')).toHaveLength(2);
  });

  it('shows an available build and its gear if the other selections disappeared', () => {
    render(<MobileLoadoutComparison items={[build('A')]} />);

    expect(screen.getByText('Build A')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Gear' })).toBeVisible();
    expect(screen.getByRole('button', { name: /Rose/ })).toBeVisible();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
