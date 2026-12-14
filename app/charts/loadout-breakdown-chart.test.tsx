import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EMPTY_MATCH_TOTALS } from '~/lib/loadout-performance';

import {
  LoadoutBreakdownChart,
  formatComparisonMetric,
  getComparisonMetric,
  getComparisonScale,
} from './loadout-breakdown-chart';

const series = [
  { id: 'one', label: 'First build', position: 0 },
  { id: 'two', label: 'Second build', position: 1 },
];

describe('Loadout breakdown chart', () => {
  it('uses one K/D scale and keeps exact ratios and sample sizes visible above its range', () => {
    const totals = new Map([
      ['one', { matchesPlayed: 3, wins: 2, kills: 25, deaths: 5 }],
      ['two', { matchesPlayed: 2, wins: 0, kills: 4, deaths: 4 }],
    ]);
    const scale = getComparisonScale('kd', [{ totals }]);
    expect(scale).toMatchObject({ maximum: 3, reference: 1 });
    render(
      <LoadoutBreakdownChart
        label="Midtown"
        metric="kd"
        scale={scale}
        series={series}
        totals={totals}
      />,
    );

    const chart = screen.getByRole('img', {
      name: /K\/D for Midtown.*First build: 5.00 K\/D over 3 matches.*Second build: 1.00 K\/D over 2 matches/,
    });
    expect(within(chart).getByText('5.00')).toBeVisible();
    expect(within(chart).getByText('1.00')).toBeVisible();
    expect(chart.querySelector('[style*="width: 100%;"]')).toBeInTheDocument();
  });

  it('distinguishes zero wins from missing data and scales counts across all shown contexts', () => {
    const totals = new Map([
      ['one', { matchesPlayed: 3, wins: 0, kills: 1, deaths: 2 }],
      ['two', EMPTY_MATCH_TOTALS],
    ]);
    const secondGroup = new Map([
      ['two', { matchesPlayed: 12, wins: 4, kills: 10, deaths: 20 }],
    ]);
    const winRate = getComparisonScale('winRate', [{ totals }]);
    expect(winRate).toMatchObject({ maximum: 1, reference: 0.5 });
    expect(
      getComparisonScale('matches', [{ totals }, { totals: secondGroup }]),
    ).toMatchObject({
      maximum: 12,
      reference: null,
    });
    expect(
      formatComparisonMetric(
        'winRate',
        getComparisonMetric('winRate', EMPTY_MATCH_TOTALS),
      ),
    ).toBe('—');
    render(
      <LoadoutBreakdownChart
        label="Midtown"
        metric="winRate"
        scale={winRate}
        series={series}
        totals={totals}
      />,
    );

    const chart = screen.getByRole('img', {
      name: /Win rate for Midtown.*First build: 0% win rate over 3 matches.*Second build: no matches/,
    });
    expect(within(chart).getByText('0%')).toBeVisible();
    expect(within(chart).getByText('—')).toBeVisible();
  });
});
