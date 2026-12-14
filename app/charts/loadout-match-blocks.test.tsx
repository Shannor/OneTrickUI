import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonMatch } from '~/api';

import { LoadoutMatchBlocks } from './loadout-match-blocks';

describe('Loadout match blocks', () => {
  it('shows more blocks on demand and keeps the shorter history’s sample size', async () => {
    const user = userEvent.setup();
    const match: LoadoutComparisonMatch = {
      snapshotId: 'one',
      map: 'Midtown',
      fireteamContext: 'solo',
      kills: 2,
      deaths: 1,
      won: true,
    };
    render(
      <LoadoutMatchBlocks
        series={[
          { id: 'one', label: 'First build', position: 0 },
          { id: 'two', label: 'Second build', position: 1 },
        ]}
        histories={
          new Map([
            ['one', Array.from({ length: 31 }, () => match)],
            ['two', [{ ...match, snapshotId: 'two', won: false }]],
          ])
        }
      />,
    );

    expect(screen.getAllByRole('img')).toHaveLength(6);
    expect(
      screen.getByRole('img', {
        name: /Win rate for Matches #1–5.*First build: 100% win rate over 5 matches.*Second build: 0% win rate over 1 match/,
      }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show more blocks' }));
    expect(
      screen.getByRole('img', {
        name: /Win rate for Match #31.*First build: 100% win rate over 1 match.*Second build: no matches/,
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Show more blocks' }),
    ).toBeNull();
  });
});
