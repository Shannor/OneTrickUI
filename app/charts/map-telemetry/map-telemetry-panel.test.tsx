import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { MapTelemetryResult } from '~/lib/metrics';

import { MapTelemetryPanel } from './map-telemetry-panel';

const sampleMaps: MapTelemetryResult[] = [
  {
    location: 'Eternity',
    avgKills: 18.5,
    avgDeaths: 9.0,
    avgAssists: 7.9,
    kd: 2.06,
    kda: 2.94,
    wins: 2,
    loses: 1,
    winRatio: 0.67,
    winPct: 67,
    count: 3,
    signal: 'strong',
    bestLoadout: {
      snapshotId: 'snap-1',
      name: 'Pulse Build',
      kd: 2.06,
      winPct: 67,
      count: 3,
    },
  },
  {
    location: 'Cirrus Plaza',
    avgKills: 10.4,
    avgDeaths: 13.0,
    avgAssists: 3.1,
    kd: 0.8,
    kda: 1.04,
    wins: 0,
    loses: 2,
    winRatio: 0,
    winPct: 0,
    count: 2,
    signal: 'swap',
    bestLoadout: {
      snapshotId: 'snap-2',
      name: 'SMG Swap Build',
      kd: 1.45,
      winPct: 100,
      count: 2,
    },
  },
  ...Array.from({ length: 7 }, (_, i) => ({
    location: `Extra Map ${i + 1}`,
    avgKills: 12,
    avgDeaths: 12,
    avgAssists: 4,
    kd: 1.0,
    kda: 1.33,
    wins: 1,
    loses: 0,
    winRatio: 1,
    winPct: 100,
    count: 1,
    signal: 'low-sample' as const,
  })),
];

describe('MapTelemetryPanel', () => {
  it('renders Strong and Swap callouts, filters by signal, searches by name, and paginates', () => {
    render(
      <MemoryRouter>
        <MapTelemetryPanel
          data={sampleMaps}
          showBestLoadout
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          loadoutSearch="?sessionId=session-1"
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Strong Maps')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'About Strong Maps' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Strong')[0]).toHaveClass(
      'text-emerald-600',
      'dark:text-emerald-400',
    );
    expect(screen.getByText('Swap Candidates')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'About Swap Candidates' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Try SMG Swap Build')).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', {
      name: /Pulse Build|SMG Swap Build/,
    })) {
      expect(link.getAttribute('href')).toMatch(
        /\/loadouts\/snap-[12]\?sessionId=session-1$/,
      );
    }

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next map page' }));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    const desktopFilterGroup = screen.getByRole('tablist', {
      name: 'Filter maps by performance signal',
    });
    const swapTab = desktopFilterGroup.querySelectorAll('button')[2];
    fireEvent.click(swapTab);
    expect(screen.getAllByText('Cirrus Plaza').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Search maps'), {
      target: { value: 'nonexistent' },
    });
    expect(
      screen.getByText('No maps match the current filter.'),
    ).toBeInTheDocument();
  });

  it('returns null when data is empty', () => {
    const { container } = render(
      <MemoryRouter>
        <MapTelemetryPanel data={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('keeps rounded card border styling on mobile and desktop viewports', () => {
    const { container } = render(
      <MemoryRouter>
        <MapTelemetryPanel data={sampleMaps} />
      </MemoryRouter>,
    );

    const section = container.querySelector('section');
    expect(section).toHaveClass(
      'rounded-xl',
      'border',
      'border-border',
      'bg-card',
    );
    expect(section).not.toHaveClass('border-0');
  });
});
