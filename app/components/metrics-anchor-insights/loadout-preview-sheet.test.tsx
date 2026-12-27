import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  MemoryRouter,
  RouterProvider,
  createMemoryRouter,
  data,
} from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import { makeItemSnapshot, makeSnapshot } from '~/test/loadout-fixtures';

import { LoadoutPreviewContainer } from './loadout-preview-container';
import { LoadoutPreviewSheet } from './loadout-preview-sheet';

const target: LoadoutPreviewTarget = {
  snapshotId: 'snap-retry',
  name: 'Trials Solar Hunter',
  kd: 1.85,
  winPct: 72,
  games: 11,
  location: 'Javelin-4',
};

const secondaryTarget: LoadoutPreviewTarget = {
  snapshotId: 'snap-void',
  name: 'Void Anchor Titan',
  kd: 1.54,
  winPct: 67,
  games: 9,
  location: 'Burnout',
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

describe('LoadoutPreviewContainer', () => {
  it('fetches snapshot preview details, surfaces errors, and retries cleanly', async () => {
    const user = userEvent.setup();
    let attempts = 0;

    const router = createMemoryRouter([
      {
        path: '/',
        Component: () => (
          <LoadoutPreviewContainer
            target={target}
            loadoutBasePath="/profile/u1/c/c1/loadouts"
            onClose={vi.fn()}
          />
        ),
        HydrateFallback: () => null,
      },
      {
        path: '/resources/snapshots/:snapshotId',
        loader: ({ params }) => {
          attempts += 1;
          if (attempts === 1) {
            return data(
              {
                snapshot: null,
                error: 'Unable to load full details for this loadout.',
              },
              { status: 502 },
            );
          }
          return data({
            snapshot: makeSnapshot({
              id: params.snapshotId ?? 'snap-retry',
              name: 'Trials Solar Hunter',
            }),
            error: null,
          });
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByText('Unable to load full details for this loadout.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('link', { name: /view loadout/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-retry');
    expect(
      screen.queryByText('Unable to load full details for this loadout.'),
    ).not.toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('reloads when target.snapshotId changes without displaying stale snapshot data', async () => {
    const requestedIds: string[] = [];
    let switchToSecondary: (() => void) | undefined;
    let resolveSecondaryLoad: (() => void) | undefined;

    function Harness() {
      const [activeTarget, setActiveTarget] =
        useState<LoadoutPreviewTarget>(target);
      switchToSecondary = () => setActiveTarget(secondaryTarget);
      return (
        <LoadoutPreviewContainer
          target={activeTarget}
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onClose={vi.fn()}
        />
      );
    }

    const router = createMemoryRouter([
      {
        path: '/',
        Component: Harness,
        HydrateFallback: () => null,
      },
      {
        path: '/resources/snapshots/:snapshotId',
        loader: async ({ params }) => {
          const snapshotId = params.snapshotId ?? '';
          requestedIds.push(snapshotId);
          if (snapshotId === 'snap-void') {
            await new Promise<void>((resolve) => {
              resolveSecondaryLoad = resolve;
            });
            return data({
              snapshot: makeSnapshot({
                id: 'snap-void',
                name: 'Void Anchor Titan',
                loadout: {
                  '1498876634': makeItemSnapshot({
                    name: 'Bygones',
                    itemHash: 2002n,
                    bucketHash: 1498876634n,
                  }),
                },
              }),
              error: null,
            });
          }
          return data({
            snapshot: makeSnapshot({
              id: snapshotId,
              name: 'Trials Solar Hunter',
              loadout: {
                '1498876634': makeItemSnapshot({
                  name: 'Ace of Spades',
                  itemHash: 1001n,
                  bucketHash: 1498876634n,
                }),
              },
            }),
            error: null,
          });
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(await screen.findByText('Ace of Spades')).toBeInTheDocument();

    act(() => {
      switchToSecondary?.();
    });

    expect(screen.queryByText('Ace of Spades')).not.toBeInTheDocument();
    expect(
      await screen.findByText('Loading loadout details…'),
    ).toBeInTheDocument();

    await act(async () => {
      resolveSecondaryLoad?.();
    });

    expect(await screen.findByText('Bygones')).toBeInTheDocument();
    expect(
      screen.queryByText('Loading loadout details…'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view loadout/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/loadouts/snap-void');
    expect(requestedIds).toEqual(['snap-retry', 'snap-void']);
  });

  it('clears a previous snapshot error immediately when switching to a new target.snapshotId', async () => {
    let switchToSecondary: (() => void) | undefined;
    let resolveSecondaryLoad: (() => void) | undefined;

    function Harness() {
      const [activeTarget, setActiveTarget] =
        useState<LoadoutPreviewTarget>(target);
      switchToSecondary = () => setActiveTarget(secondaryTarget);
      return (
        <LoadoutPreviewContainer
          target={activeTarget}
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onClose={vi.fn()}
        />
      );
    }

    const router = createMemoryRouter([
      {
        path: '/',
        Component: Harness,
        HydrateFallback: () => null,
      },
      {
        path: '/resources/snapshots/:snapshotId',
        loader: async ({ params }) => {
          const snapshotId = params.snapshotId ?? '';
          if (snapshotId === 'snap-retry') {
            return data(
              {
                snapshot: null,
                error: 'Unable to load full details for this loadout.',
              },
              { status: 502 },
            );
          }
          await new Promise<void>((resolve) => {
            resolveSecondaryLoad = resolve;
          });
          return data({
            snapshot: makeSnapshot({
              id: 'snap-void',
              name: 'Void Anchor Titan',
              loadout: {
                '1498876634': makeItemSnapshot({
                  name: 'Bygones',
                  itemHash: 2002n,
                  bucketHash: 1498876634n,
                }),
              },
            }),
            error: null,
          });
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByText('Unable to load full details for this loadout.'),
    ).toBeInTheDocument();

    act(() => {
      switchToSecondary?.();
    });

    expect(
      screen.queryByText('Unable to load full details for this loadout.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Loading loadout details…')).toBeInTheDocument();

    await act(async () => {
      resolveSecondaryLoad?.();
    });

    expect(await screen.findByText('Bygones')).toBeInTheDocument();
  });
});
