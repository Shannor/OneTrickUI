import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Stats } from '~/api';
import { makeGunStat } from '~/test/loadout-fixtures';

import { WeaponStats } from './weapon-stats';

describe('WeaponStats', () => {
  it('renders compact stat pills in a 3-column grid sorted in Destiny stat order', () => {
    const nineStats: Stats = {
      '1931675084': makeGunStat({
        hash: 1931675084n,
        name: 'Ammo Generation',
        description: '',
        value: 56n,
      }),
      '3555269338': makeGunStat({
        hash: 3555269338n,
        name: 'Zoom',
        description: '',
        value: 14n,
      }),
      '4043523819': makeGunStat({
        hash: 4043523819n,
        name: 'Impact',
        description: '',
        value: 92n,
      }),
      '1240592695': makeGunStat({
        hash: 1240592695n,
        name: 'Range',
        description: '',
        value: 87n,
      }),
      '155624089': makeGunStat({
        hash: 155624089n,
        name: 'Stability',
        description: '',
        value: 56n,
      }),
      '943549884': makeGunStat({
        hash: 943549884n,
        name: 'Handling',
        description: '',
        value: 31n,
      }),
      '4188031367': makeGunStat({
        hash: 4188031367n,
        name: 'Reload Speed',
        description: '',
        value: 24n,
      }),
      '1345609583': makeGunStat({
        hash: 1345609583n,
        name: 'Aim Assistance',
        description: '',
        value: 67n,
      }),
      '2714457168': makeGunStat({
        hash: 2714457168n,
        name: 'Airborne Effectiveness',
        description: '',
        value: 21n,
      }),
    };

    render(<WeaponStats stats={nineStats} compact={true} />);
    const grid = screen.getByTestId('weapon-stats-grid');
    expect(grid).toHaveClass('grid', 'grid-cols-3');
    expect(grid.children).toHaveLength(9);
    expect(grid.children[0]).toHaveTextContent('Impact92');
    expect(grid.children[1]).toHaveTextContent('Range87');
    expect(grid.children[8]).toHaveTextContent('A.G.56');
  });
});
