import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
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
  it('renders Strong and Swap callouts, sorts columns, filters by signal, searches by name, and paginates', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MapTelemetryPanel
          data={sampleMaps}
          showBestLoadout
          loadoutBasePath="/profile/u1/c/c1/loadouts"
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Strong Maps')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'About Strong Maps' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Swap Candidates')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'About Swap Candidates' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Try SMG Swap Build')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /Pulse Build/i })[0],
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-1');

    const table = screen.getByRole('table');
    expect(within(table).getByText('Cirrus Plaza')).toBeInTheDocument();
    expect(within(table).queryByText('Extra Map 6')).not.toBeInTheDocument();

    const kdSortButton = within(table).getByRole('button', { name: /k\/d/i });
    await user.click(kdSortButton);
    expect(within(table).queryByText('Cirrus Plaza')).not.toBeInTheDocument();
    expect(within(table).getByText('Extra Map 6')).toBeInTheDocument();

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next map page' }));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    const desktopFilterGroup = screen.getByRole('tablist', {
      name: 'Filter maps by performance signal',
    });
    await user.click(
      within(desktopFilterGroup).getByRole('tab', { name: /swap/i }),
    );
    expect(screen.getAllByText('Cirrus Plaza').length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText('Search maps'), 'nonexistent');
    expect(
      screen.getByText('No maps match the current filter.'),
    ).toBeInTheDocument();
  });

  it('renders Avg K/D/A column when showBestLoadout is false', () => {
    render(
      <MemoryRouter>
        <MapTelemetryPanel
          data={sampleMaps.slice(0, 2)}
          showBestLoadout={false}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('columnheader', { name: 'Avg K/D/A' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Top Loadout')).not.toBeInTheDocument();
  });

  it('returns null when data is empty', () => {
    const { container } = render(
      <MemoryRouter>
        <MapTelemetryPanel data={[]} />
      </MemoryRouter>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('toggles descending and ascending sort when clicking the active column header or mobile direction button', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MapTelemetryPanel data={sampleMaps.slice(0, 3)} />
      </MemoryRouter>,
    );

    const table = screen.getByRole('table');
    const getRowMapNames = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0].textContent);

    // Default: count desc -> Eternity (3), Cirrus Plaza (2), Extra Map 1 (1)
    expect(getRowMapNames()).toEqual([
      'Eternity',
      'Cirrus Plaza',
      'Extra Map 1',
    ]);
    expect(
      within(table).getByRole('button', { name: 'Matches' }).closest('th'),
    ).toHaveAttribute('aria-sort', 'descending');
    expect(
      within(table)
        .getByRole('button', { name: 'K/D (vs 1.0 Target)' })
        .closest('th'),
    ).toHaveAttribute('aria-sort', 'none');

    // Click active Matches header -> toggles to asc
    await user.click(within(table).getByRole('button', { name: 'Matches' }));
    expect(getRowMapNames()).toEqual([
      'Extra Map 1',
      'Cirrus Plaza',
      'Eternity',
    ]);
    expect(
      within(table).getByRole('button', { name: 'Matches' }).closest('th'),
    ).toHaveAttribute('aria-sort', 'ascending');

    // Click K/D header -> switches to kd desc
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );
    expect(getRowMapNames()).toEqual([
      'Eternity',
      'Extra Map 1',
      'Cirrus Plaza',
    ]);
    expect(
      within(table)
        .getByRole('button', { name: 'K/D (vs 1.0 Target)' })
        .closest('th'),
    ).toHaveAttribute('aria-sort', 'descending');

    // Click mobile sort direction button -> flips kd to asc
    const descButton = screen.getByRole('button', {
      name: 'Sort descending, switch to ascending',
    });
    expect(descButton).toHaveAttribute('aria-pressed', 'false');
    await user.click(descButton);
    expect(getRowMapNames()).toEqual([
      'Cirrus Plaza',
      'Extra Map 1',
      'Eternity',
    ]);
    expect(
      screen.getByRole('button', {
        name: 'Sort ascending, switch to descending',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports controlled filterState and emits functional updaters via onFilterStateChange', async () => {
    const user = userEvent.setup();
    const initialState = {
      filter: 'all' as const,
      sortBy: 'kd' as const,
      sortDir: 'desc' as const,
      searchQuery: '',
    };
    const onFilterStateChange = vi.fn();

    render(
      <MemoryRouter>
        <MapTelemetryPanel
          data={sampleMaps.slice(0, 3)}
          filterState={initialState}
          onFilterStateChange={onFilterStateChange}
        />
      </MemoryRouter>,
    );

    const table = screen.getByRole('table');
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );
    expect(onFilterStateChange).toHaveBeenCalledTimes(1);
    const updater = onFilterStateChange.mock.calls[0][0];
    expect(typeof updater).toBe('function');
    expect(updater(initialState)).toEqual({
      filter: 'all',
      sortBy: 'kd',
      sortDir: 'asc',
      searchQuery: '',
    });
  });

  it('calls onPreviewLoadout from Swap callout, desktop table row, and mobile row when provided', async () => {
    const user = userEvent.setup();
    const onPreviewLoadout = vi.fn();

    render(
      <MemoryRouter>
        <MapTelemetryPanel
          data={sampleMaps}
          showBestLoadout
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onPreviewLoadout={onPreviewLoadout}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Try SMG Swap Build' }));
    expect(onPreviewLoadout).toHaveBeenCalledWith({
      snapshotId: 'snap-2',
      name: 'SMG Swap Build',
      kd: 1.45,
      winPct: 100,
      games: 2,
      location: 'Cirrus Plaza',
    });

    const table = screen.getByRole('table');
    await user.click(
      within(table).getAllByRole('button', { name: /Pulse Build/i })[0],
    );
    expect(onPreviewLoadout).toHaveBeenCalledTimes(2);

    const pulseButtons = screen.getAllByRole('button', {
      name: /Pulse Build/i,
    });
    const mobilePulseButton = pulseButtons.find((btn) => !table.contains(btn));
    expect(mobilePulseButton).toBeDefined();
    await user.click(mobilePulseButton!);
    expect(onPreviewLoadout).toHaveBeenCalledTimes(3);
  });
});
