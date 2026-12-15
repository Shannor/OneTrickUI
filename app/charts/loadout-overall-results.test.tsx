import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LoadoutComparisonMatch } from '~/api';

import { LoadoutOverallResults } from './loadout-overall-results';

const series = [
  { id: 'one', label: 'First build', position: 0 },
  { id: 'two', label: 'Second build', position: 1 },
];
const totals = new Map([
  ['one', { matchesPlayed: 3, wins: 2, kills: 30, deaths: 20 }],
  ['two', { matchesPlayed: 1, wins: 0, kills: 1, deaths: 2 }],
]);

describe('Loadout overall results', () => {
  it('shows pooled stats and states when the distribution uses fewer matches', () => {
    const recordedMatch: LoadoutComparisonMatch = {
      snapshotId: 'one',
      map: 'Midtown',
      fireteamContext: 'solo',
      kills: 2,
      deaths: 1,
      won: true,
    };

    render(
      <LoadoutOverallResults
        series={series}
        totals={totals}
        histories={new Map([['one', [recordedMatch]]])}
      />,
    );

    const winRates = within(screen.getByRole('region', { name: 'Win rate' }));
    expect(winRates.getByText('66.7%')).toBeVisible();
    expect(winRates.getByText('0%')).toBeVisible();
    expect(winRates.getByText('0 wins in 1 match')).toBeVisible();
    const kd = within(screen.getByRole('region', { name: 'K/D by match' }));
    expect(kd.getByText('1.50')).toBeVisible();
    expect(kd.getByText('0.50')).toBeVisible();
    expect(kd.getByText('K/D ranges cover 1 of 3 matches.')).toBeVisible();
    expect(kd.getByText('Match-level K/D unavailable.')).toBeVisible();
    const legend = within(kd.getByRole('list', { name: 'K/D ranges' }));
    const labels = ['Below 1.0', '1.0 to under 1.5', '1.5 or higher'];
    expect(
      legend.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(labels);
    const row = within(kd.getByText('First build').closest('li')!);
    expect(row.getAllByRole('term').map((item) => item.textContent)).toEqual(
      labels,
    );
    expect(
      row.getAllByRole('definition').map((item) => item.textContent),
    ).toEqual(['0', '0', '1']);
  });

  it('shows a single empty state when no builds have matching games', () => {
    render(
      <LoadoutOverallResults
        series={series}
        totals={new Map()}
        histories={new Map()}
      />,
    );

    expect(
      screen.getByText('No tracked matches for these filters.'),
    ).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Win rate' })).toBeNull();
  });
});
