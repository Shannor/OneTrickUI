import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type {
  LoadoutBreakdownGroup,
  MatchTotals,
} from '~/lib/loadout-performance';

import { LoadoutBreakdownRows } from './loadout-breakdown-rows';

const series = [
  { id: 'one', label: 'Anchor', position: 0 },
  { id: 'two', label: 'Defensive', position: 1 },
  { id: 'three', label: 'Punish', position: 2 },
];
const totals: MatchTotals = {
  matchesPlayed: 2,
  wins: 1,
  kills: 27,
  deaths: 15,
};
const allBuilds = new Map(series.map(({ id }) => [id, totals]));
const groups: LoadoutBreakdownGroup[] = [
  ...['Cirrus Plaza', 'Javelin-4', 'Bannerfall', 'Pacifica'].map((key) => ({
    key,
    matches: 6,
    totals: allBuilds,
  })),
  {
    key: 'Midtown',
    matches: 4,
    totals: new Map([
      ['one', totals],
      ['two', totals],
    ]),
  },
];

describe('Loadout breakdown rows', () => {
  it('groups three-build maps and reveals more without losing an open row', async () => {
    const user = userEvent.setup();
    const props = {
      groups,
      series,
      dimension: 'map',
      metric: 'winRate',
      isMobile: true,
      labelFor: (key: string) => key,
    } as const;
    const { rerender } = render(
      <LoadoutBreakdownRows {...props} layout="bars" />,
    );

    const shared = within(
      screen.getByRole('region', { name: 'All 3 builds played' }),
    );
    expect(shared.getByText('4 maps')).toBeVisible();
    expect(shared.queryByText('Pacifica')).not.toBeInTheDocument();
    const midtown = screen.getByText('Midtown').closest('summary')!;
    expect(midtown).toHaveAccessibleName(/Punish: no matches/);

    const cirrus = shared.getByText('Cirrus Plaza').closest('summary')!;
    await user.click(cirrus);
    expect(
      within(cirrus.closest('details')!).getAllByText('1 of 2'),
    ).toHaveLength(3);
    await user.click(
      shared.getByRole('button', {
        name: 'Show 1 more map in All 3 builds played',
      }),
    );
    expect(shared.getByText('Pacifica')).toBeVisible();

    rerender(<LoadoutBreakdownRows {...props} layout="columns" />);
    expect(shared.getByText('Cirrus Plaza').closest('details')).toHaveAttribute(
      'open',
    );
    expect(
      within(cirrus.closest('details')!).getAllByText('1.80'),
    ).toHaveLength(3);
  });
});
