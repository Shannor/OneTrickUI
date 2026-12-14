import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RouterContextProvider,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as updateLoadoutAction } from '~/actions/update-loadout';
import { type AuthResponse, updateSnapshot } from '~/api';
import { toast } from '~/components/ui/sonner';

import { LoadoutUpdateForm } from './loadout-update-form';

vi.mock('~/.server/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/.server/auth')>();
  return {
    ...actual,
    getAuth: vi.fn(),
  };
});

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    updateSnapshot: vi.fn(),
  };
});

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const ownerAuth: AuthResponse = {
  id: 'user-1',
  accessToken: 'access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  membershipId: 'mem-1',
  primaryMembershipId: 'mem-primary',
  timestamp: new Date('2026-12-01T00:00:00Z'),
};

describe('LoadoutUpdateForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(ownerAuth);
  });

  function renderForm(props: Parameters<typeof LoadoutUpdateForm>[0]) {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <LoadoutUpdateForm {...props} />,
      },
      {
        path: '/action/update-loadout',
        action: (args) =>
          updateLoadoutAction({
            ...args,
            context: new RouterContextProvider(),
            url: new URL(args.request.url),
            pattern: '/action/update-loadout',
          } as unknown as Parameters<typeof updateLoadoutAction>[0]),
      },
    ]);
    return render(<RouterProvider router={router} />);
  }

  it('submits edited loadout name and description through the real update-loadout action and shows success toast', async () => {
    vi.mocked(updateSnapshot).mockResolvedValueOnce({
      data: { id: 'snap-123' },
      error: undefined,
    } as Awaited<ReturnType<typeof updateSnapshot>>);

    const user = userEvent.setup();
    renderForm({
      snapshotId: 'snap-123',
      defaultName: 'PvP Meta Build',
      defaultDescription: 'High mobility Titan build',
    });

    const nameInput = screen.getByPlaceholderText('Loadout Name');
    const descTextarea = screen.getByPlaceholderText('Add a description...');
    expect(nameInput).toHaveValue('PvP Meta Build');
    expect(descTextarea).toHaveValue('High mobility Titan build');

    await user.clear(nameInput);
    await user.type(nameInput, 'Solar Rose Setup');
    await user.clear(descTextarea);
    await user.type(descTextarea, '3v3 main build');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(updateSnapshot).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-123' },
        body: {
          name: 'Solar Rose Setup',
          description: '3v3 main build',
        },
        headers: {
          Authorization: 'Bearer access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'user-1',
        },
      });
    });

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        'Loadout updated successfully',
      );
    });
  });

  it('shows an error toast when the real update-loadout action rejects an empty name', async () => {
    const user = userEvent.setup();
    renderForm({
      snapshotId: 'snap-123',
      defaultName: 'PvP Meta Build',
    });

    const nameInput = screen.getByPlaceholderText('Loadout Name');
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to update loadout');
    });
    expect(updateSnapshot).not.toHaveBeenCalled();
  });
});
