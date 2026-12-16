import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CharacterSnapshot, ItemSnapshot } from '~/api';
import { KineticBucket } from '~/constants/hashes';

import { LoadoutComparisonOption } from './loadout-comparison-option';

const weapon: ItemSnapshot = {
  instanceId: 'rose',
  name: 'Rose',
  itemHash: 1n,
  details: {
    baseInfo: {
      name: 'Rose',
      itemHash: 1n,
      instanceId: 'rose',
      bucketHash: BigInt(KineticBucket),
      itemTypeAndTierDisplayName: 'Legendary Hand Cannon',
      itemTypeDisplayName: 'Hand Cannon',
      tierTypeName: 'Legendary',
      tierType: 5,
    },
    perks: [],
    stats: {},
  },
};

const snapshot: CharacterSnapshot = {
  id: 'build',
  name: 'Competitive build',
  userId: 'owner',
  characterId: 'hunter',
  hash: 'build',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  isFocused: false,
  loadout: { [KineticBucket]: weapon },
};

describe('LoadoutComparisonOption', () => {
  it('offers an entire row as a selection target with identifying gear and match stats', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <LoadoutComparisonOption
        snapshot={snapshot}
        matches={12}
        kd={1.25}
        winRate={0.75}
        checked={false}
        disabled={false}
        onChange={onChange}
      />,
    );

    const option = screen.getByRole('checkbox', {
      name: 'Include Competitive build',
    });
    expect(option).not.toBeChecked();
    expect(screen.getByText('12 matches')).toBeVisible();
    expect(screen.getByText('1.25 K/D')).toBeVisible();
    expect(screen.getByText('75% win rate')).toBeVisible();
    await user.click(screen.getByText('Rose'));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('disables an unselected build when the comparison is full', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <LoadoutComparisonOption
        snapshot={snapshot}
        matches={0}
        checked={false}
        disabled
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(screen.getByText('0 matches')).toBeVisible();
    await user.click(screen.getByText(snapshot.name));
    expect(onChange).not.toHaveBeenCalled();
  });
});
