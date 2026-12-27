import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { makeSnapshot } from '~/test/loadout-fixtures';

import { LoadoutPreviewSheet } from './loadout-preview-sheet';

const target = {
  snapshotId: 'snap-retry',
  name: 'Trials Solar Hunter',
  kd: 1.85,
  winPct: 72,
  games: 11,
  location: 'Javelin-4',
};

describe('LoadoutPreviewSheet', () => {
  it('renders loaded snapshot details with View Loadout link', () => {
    render(
      <MemoryRouter>
        <LoadoutPreviewSheet
          target={target}
          snapshot={makeSnapshot({
            id: 'snap-retry',
            name: 'Trials Solar Hunter',
          })}
          loading={false}
          error={null}
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onRetry={vi.fn()}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'Trials Solar Hunter' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('1.85 K/D · 72% W (11m) on Javelin-4'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view loadout/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-retry');
  });

  it('shows a loading indicator while fetching details', () => {
    render(
      <MemoryRouter>
        <LoadoutPreviewSheet
          target={target}
          snapshot={null}
          loading={true}
          error={null}
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onRetry={vi.fn()}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Loading loadout details…')).toBeInTheDocument();
  });

  it('shows an error state and triggers onRetry when clicking Retry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <MemoryRouter>
        <LoadoutPreviewSheet
          target={target}
          snapshot={null}
          loading={false}
          error="Unable to load full details for this loadout."
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onRetry={onRetry}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('Unable to load full details for this loadout.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
