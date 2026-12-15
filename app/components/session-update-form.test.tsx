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
import { action as updateSessionAction } from '~/actions/update-session';
import { type AuthResponse, updateSession } from '~/api';
import { toast } from '~/components/ui/sonner';

import { SessionUpdateForm } from './session-update-form';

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
    updateSession: vi.fn(),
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

describe('SessionUpdateForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(ownerAuth);
  });

  function renderForm(props: Parameters<typeof SessionUpdateForm>[0]) {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <SessionUpdateForm {...props} />,
      },
      {
        path: '/action/update-session',
        action: (args) =>
          updateSessionAction({
            ...args,
            context: new RouterContextProvider(),
            url: new URL(args.request.url),
            pattern: '/action/update-session',
          } as unknown as Parameters<typeof updateSessionAction>[0]),
      },
    ]);
    return render(<RouterProvider router={router} />);
  }

  it('submits edited session name and description through the real update-session action and shows success toast', async () => {
    vi.mocked(updateSession).mockResolvedValueOnce({
      data: { id: 'sess-123' },
      error: undefined,
    } as Awaited<ReturnType<typeof updateSession>>);

    const user = userEvent.setup();
    renderForm({
      sessionId: 'sess-123',
      defaultName: 'Trials Grind',
      defaultDescription: 'Flawless attempt',
    });

    const nameInput = screen.getByPlaceholderText('Session Name');
    const descTextarea = screen.getByPlaceholderText('Add a description...');
    expect(nameInput).toHaveValue('Trials Grind');
    expect(descTextarea).toHaveValue('Flawless attempt');

    await user.clear(nameInput);
    await user.type(nameInput, 'Flawless Card');
    await user.clear(descTextarea);
    await user.type(descTextarea, '7-0 solo run');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(updateSession).toHaveBeenCalledWith({
        path: { sessionId: 'sess-123' },
        body: {
          name: 'Flawless Card',
          description: '7-0 solo run',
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
        'Session updated successfully',
      );
    });
  });

  it('shows an error toast when the real update-session action returns an API error', async () => {
    vi.mocked(updateSession).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Backend unavailable' },
    } as Awaited<ReturnType<typeof updateSession>>);

    const user = userEvent.setup();
    renderForm({
      sessionId: 'sess-123',
      defaultName: 'Trials Grind',
    });

    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to update session');
    });
  });
});
