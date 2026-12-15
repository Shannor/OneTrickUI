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
import { action as deleteSessionAction } from '~/actions/delete-session';
import { type AuthResponse, deleteSession } from '~/api';

import { DeleteSessionDialog } from './delete-session-dialog';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    deleteSession: vi.fn(),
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

describe('DeleteSessionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(ownerAuth);
  });

  function renderDialog(props: Parameters<typeof DeleteSessionDialog>[0]) {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <DeleteSessionDialog {...props} />,
      },
      {
        path: '/profile/:id/c/:characterId/sessions',
        element: <div>Sessions List</div>,
      },
      {
        path: '/action/delete-session',
        action: (args) =>
          deleteSessionAction({
            ...args,
            context: new RouterContextProvider(),
            url: new URL(args.request.url),
            pattern: '/action/delete-session',
          } as unknown as Parameters<typeof deleteSessionAction>[0]),
      },
    ]);
    render(<RouterProvider router={router} />);
    return { router };
  }

  it('opens confirmation modal, submits through the real delete-session action, and redirects to sessions', async () => {
    vi.mocked(deleteSession).mockResolvedValueOnce({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof deleteSession>>);

    const user = userEvent.setup();
    const { router } = renderDialog({
      sessionId: 'sess-123',
      sessionName: 'Trials Run',
      characterId: 'char-456',
      userId: 'user-789',
    });

    await user.click(screen.getByRole('button', { name: /delete session/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete "Trials Run"')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/are you sure you want to delete this session/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: /cancel/i }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /delete session/i }),
    );

    await waitFor(() => {
      expect(deleteSession).toHaveBeenCalledWith({
        path: { sessionId: 'sess-123' },
        headers: {
          Authorization: 'Bearer access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'user-789',
        },
      });
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-789/c/char-456/sessions',
      );
      expect(router.state.location.search).toBe('?toast=session_deleted');
    });
  });

  it('blocks deletion when the authenticated user does not own the session', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      ...ownerAuth,
      id: 'different-user',
    });

    const user = userEvent.setup();
    const { router } = renderDialog({
      sessionId: 'sess-123',
      sessionName: 'Trials Run',
      characterId: 'char-456',
      userId: 'user-789',
    });

    await user.click(screen.getByRole('button', { name: /delete session/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /delete session/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Forbidden: You can only delete your own sessions',
      );
    });
    expect(deleteSession).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  it('clears stale error alerts when closed and reopened and hides the alert while a retry is pending', async () => {
    vi.mocked(deleteSession).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Temporary failure' },
    } as Awaited<ReturnType<typeof deleteSession>>);

    let resolveRetry!: (
      value: Awaited<ReturnType<typeof deleteSession>>,
    ) => void;
    vi.mocked(deleteSession).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRetry = resolve;
        }) as ReturnType<typeof deleteSession>,
    );

    const user = userEvent.setup();
    const { router } = renderDialog({
      sessionId: 'sess-123',
      sessionName: 'Trials Run',
      characterId: 'char-456',
      userId: 'user-789',
    });

    await user.click(screen.getByRole('button', { name: /delete session/i }));
    const firstDialog = screen.getByRole('dialog');
    await user.click(
      within(firstDialog).getByRole('button', { name: /delete session/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Temporary failure',
    );

    // Closing and reopening clears the stale alert
    await user.click(
      within(firstDialog).getByRole('button', { name: /cancel/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /delete session/i }));
    const reopenedDialog = screen.getByRole('dialog');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Retry while pending keeps the alert hidden and disables confirm until resolved
    await user.click(
      within(reopenedDialog).getByRole('button', { name: /delete session/i }),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      within(reopenedDialog).getByRole('button', { name: /delete session/i }),
    ).toBeDisabled();

    resolveRetry({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof deleteSession>>);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-789/c/char-456/sessions',
      );
    });
  });
});
