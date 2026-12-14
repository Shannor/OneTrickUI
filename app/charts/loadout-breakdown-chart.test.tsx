import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EMPTY_MATCH_TOTALS } from '~/lib/loadout-performance';

import {
  LoadoutPerformanceBar,
  formatComparisonMetric,
  getComparisonMetric,
  getComparisonScale,
} from './loadout-breakdown-chart';

describe('Loadout breakdown charts', () => {
  it('caps the K/D bar to the shared scale while preserving the exact ratio', () => {
    const totals = { matchesPlayed: 3, wins: 2, kills: 25, deaths: 5 };
    const value = getComparisonMetric('kd', totals);
    const scale = getComparisonScale('kd');
    expect(scale).toMatchObject({ maximum: 3, reference: 1 });
    expect(formatComparisonMetric('kd', value)).toBe('5.00');

    render(
      <div data-testid="chart">
        <LoadoutPerformanceBar position={0} value={value} scale={scale} />
      </div>,
    );
    const chart = screen.getByTestId('chart');
    expect(chart.querySelector('[style*="width: 100%;"]')).toBeInTheDocument();
    expect(chart.querySelector('[style*="left: 33.333"]')).toBeInTheDocument();
  });

  it('distinguishes zero wins from missing matches and marks even win rate', () => {
    expect(getComparisonScale('winRate')).toMatchObject({
      maximum: 1,
      reference: 0.5,
    });
    expect(
      formatComparisonMetric(
        'winRate',
        getComparisonMetric('winRate', EMPTY_MATCH_TOTALS),
      ),
    ).toBe('—');
    expect(
      formatComparisonMetric(
        'winRate',
        getComparisonMetric('winRate', {
          ...EMPTY_MATCH_TOTALS,
          matchesPlayed: 3,
        }),
      ),
    ).toBe('0%');
  });
});
