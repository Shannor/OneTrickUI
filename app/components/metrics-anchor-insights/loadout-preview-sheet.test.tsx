import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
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
  it('fetches the snapshot via the resource route and renders details with View Loadout link', async () => {
    const loader = vi.fn().mockResolvedValue({
      snapshot: makeSnapshot({ id: 'snap-retry', name: 'Trials Solar Hunter' }),
      error: null,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <LoadoutPreviewSheet
              target={target}
              loadoutBasePath="/profile/u1/c/c1/loadouts"
              onClose={vi.fn()}
            />
          ),
        },
        {
          path: '/resources/snapshots/:snapshotId',
          loader,
        },
      ],
      { initialEntries: ['/'] },
    );

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { name: 'Trials Solar Hunter' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('1.85 K/D · 72% W (11m) on Javelin-4'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view loadout/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-retry');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shows an error on transient failure and retries cleanly when clicking Retry', async () => {
    const user = userEvent.setup();
    const loader = vi
      .fn()
      .mockResolvedValueOnce({
        snapshot: null,
        error: 'Unable to load full details for this loadout.',
      })
      .mockResolvedValueOnce({
        snapshot: makeSnapshot({ id: 'snap-retry', name: 'Trials Solar Hunter' }),
        error: null,
      });

    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <LoadoutPreviewSheet
              target={target}
              loadoutBasePath="/profile/u1/c/c1/loadouts"
              onClose={vi.fn()}
            />
          ),
        },
        {
          path: '/resources/snapshots/:snapshotId',
          loader,
        },
      ],
      { initialEntries: ['/'] },
    );

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByText('Unable to load full details for this loadout.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('button', { name: /retry/i }).catch(() => null),
    ).toBeNull();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('link', { name: /view loadout/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-retry');
  });
});
