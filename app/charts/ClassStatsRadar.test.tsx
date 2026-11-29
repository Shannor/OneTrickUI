import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClassStatsRadar, getRadarTickYOffset } from './ClassStatsRadar';

const mockUseIsMobile = vi.fn();
const radarChartPropsSpy = vi.fn();

vi.mock('~/hooks/use-mobile', () => ({
  useIsMobile: () => mockUseIsMobile(),
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    RadarChart: (props: Record<string, unknown>) => {
      radarChartPropsSpy(props);
      return <actual.RadarChart {...props} />;
    },
  };
});

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

describe('ClassStatsRadar', () => {
  const mockData = [
    { stat: 'Mobility', value: 70 },
    { stat: 'Resilience', value: 100 },
  ];

  beforeEach(() => {
    mockUseIsMobile.mockReset();
    mockUseIsMobile.mockReturnValue(false);
    radarChartPropsSpy.mockReset();
  });

  it('renders radar chart container when data is provided', () => {
    const { container } = render(<ClassStatsRadar data={mockData} />);
    const chartEl = container.querySelector('[data-chart]');
    expect(chartEl).not.toBeNull();
    expect(chartEl).toHaveClass(
      'w-full',
      'min-w-0',
      'min-h-[280px]',
      'sm:min-h-[320px]',
    );
  });

  it('merges custom className onto the chart container', () => {
    const { container } = render(
      <ClassStatsRadar data={mockData} className="lg:flex-1" />,
    );
    const chartEl = container.querySelector('[data-chart]');
    expect(chartEl).toHaveClass('w-full', 'lg:flex-1');
  });

  it('returns null when data is empty or undefined', () => {
    const { container } = render(<ClassStatsRadar data={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('uses a more compact outerRadius on mobile viewports than desktop', () => {
    mockUseIsMobile.mockReturnValue(true);
    render(<ClassStatsRadar data={mockData} />);
    expect(radarChartPropsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ outerRadius: '58%' }),
    );

    mockUseIsMobile.mockReturnValue(false);
    render(<ClassStatsRadar data={mockData} />);
    expect(radarChartPropsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ outerRadius: '66%' }),
    );
  });
});

describe('getRadarTickYOffset', () => {
  it('offsets top and bottom vertices and leaves side vertices unchanged', () => {
    expect(getRadarTickYOffset(0, 6)).toBe(-14);
    expect(getRadarTickYOffset(3, 6)).toBe(6);
    expect(getRadarTickYOffset(1, 6)).toBe(0);
    expect(getRadarTickYOffset(4, 6)).toBe(0);
  });
});
