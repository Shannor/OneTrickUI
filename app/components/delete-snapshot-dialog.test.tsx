import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RouterContextProvider,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as deleteSnapshotAction } from '~/actions/delete-snapshot';
import { type AuthResponse, deleteSnapshot } from '~/api';

import { DeleteSnapshotDialog } from './delete-snapshot-dialog';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    deleteSnapshot: vi.fn(),
  };
});

const ownerAuth: AuthResponse = {
  id: 'user-789',
  accessToken: 'access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-primary',
  timestamp: new Date('2026-12-01T00:00:00Z'),
};

describe('DeleteSnapshotDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(ownerAuth);
  });

  function renderDialog(props: Parameters<typeof DeleteSnapshotDialog>[0]) {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <DeleteSnapshotDialog {...props} />,
      },
      {
        path: '/profile/:id/c/:characterId/loadouts',
        element: <div>Loadouts List</div>,
      },
      {
        path: '/action/delete-snapshot',
        action: (args) =>
          deleteSnapshotAction({
            ...args,
            context: new RouterContextProvider(),
            url: new URL(args.request.url),
            pattern: '/action/delete-snapshot',
          } as unknown as Parameters<typeof deleteSnapshotAction>[0]),
      },
    ]);
    render(<RouterProvider router={router} />);
    return { router };
  }

  it('opens confirmation modal, submits through the real delete-snapshot action, and redirects to loadouts', async () => {
    vi.mocked(deleteSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof deleteSnapshot>>);

    const user = userEvent.setup();
    const { router } = renderDialog({
      snapshotId: 'snap-123',
      snapshotName: 'Meta Loadout',
      characterId: 'char-456',
      userId: 'user-789',
    });

    await user.click(screen.getByRole('button', { name: /delete loadout/i }));

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Delete "Meta Loadout"'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/are you sure you want to delete this loadout/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: /cancel/i }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /delete loadout/i }),
    );

    await waitFor(() => {
      expect(deleteSnapshot).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-123' },
        headers: {
          Authorization: 'Bearer access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'user-789',
        },
      });
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-789/c/char-456/loadouts',
      );
      expect(router.state.location.search).toBe(
        '?toast=snapshot_deleted&deletedSnapshot=snap-123',
      );
    });
  });

  it('submits redirectTo through the real delete-snapshot action to preserve loadouts filters', async () => {
    vi.mocked(deleteSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof deleteSnapshot>>);

    const user = userEvent.setup();
    const { router } = renderDialog({
      snapshotId: 'snap-123',
      snapshotName: 'Meta Loadout',
      characterId: 'char-456',
      userId: 'user-789',
      redirectTo:
        '/profile/user-789/c/char-456/loadouts?kinetic=1001&mode=trials',
    });

    await user.click(screen.getByRole('button', { name: /delete loadout/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /delete loadout/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-789/c/char-456/loadouts',
      );
      expect(router.state.location.search).toBe(
        '?kinetic=1001&mode=trials&toast=snapshot_deleted&deletedSnapshot=snap-123',
      );
    });
  });

  it('stays on the current route when the deleteSnapshot API returns an error', async () => {
    vi.mocked(deleteSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Snapshot is locked' },
    } as Awaited<ReturnType<typeof deleteSnapshot>>);

    const user = userEvent.setup();
    const { router } = renderDialog({
      snapshotId: 'snap-123',
      snapshotName: 'Meta Loadout',
      characterId: 'char-456',
      userId: 'user-789',
    });

    await user.click(screen.getByRole('button', { name: /delete loadout/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /delete loadout/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Snapshot is locked');
    });
    expect(deleteSnapshot).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/');
  });
});
