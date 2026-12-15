import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  type ActionFunctionArgs,
  RouterContextProvider,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as startSessionAction } from '~/actions/start-session';
import { type AuthResponse, startSession } from '~/api';
import { toast } from '~/components/ui/sonner';

import {
  StartSessionDialog,
  getStartSessionErrorMessage,
} from './start-session-dialog';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    startSession: vi.fn(),
  };
});

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const mockAuth: AuthResponse = {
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

const startSessionActionRoute = {
  path: '/action/start-session',
  action: (args: ActionFunctionArgs) =>
    startSessionAction({
      ...args,
      context: new RouterContextProvider(),
      url: new URL(args.request.url),
      pattern: '/action/start-session',
    } as unknown as Parameters<typeof startSessionAction>[0]),
};

describe('StartSessionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(mockAuth);
  });

  it('formats transient not-in-fireteam errors with clear retry guidance', () => {
    expect(
      getStartSessionErrorMessage({
        message: 'target user is not in your current fireteam',
        status: 'UnknownError',
      }),
    ).toBe(
      'Teammate was not detected in your current Destiny 2 fireteam. If they are swapping Guardians or loading in, wait a moment and try again.',
    );
    expect(getStartSessionErrorMessage('Session already active')).toBe(
      'Session already active',
    );
  });

  it('opens dialog, submits Track Competitive Score through the real start-session action, and navigates to the new session', async () => {
    vi.mocked(startSession).mockResolvedValueOnce({
      data: { id: 'sess-new', userId: 'user-1', characterId: 'char-100' },
      error: undefined,
    } as Awaited<ReturnType<typeof startSession>>);

    const user = userEvent.setup();
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <StartSessionDialog
            characterId="char-100"
            userId="user-1"
            triggerLabel="Start First Session"
          />
        ),
      },
      {
        path: '/profile/:id/c/:characterId/sessions/:sessionId',
        element: <div>New Session Page</div>,
      },
      startSessionActionRoute,
    ]);

    render(<RouterProvider router={router} />);

    await user.click(
      screen.getByRole('button', { name: /start first session/i }),
    );

    expect(
      screen.getByText(
        /configure tracking options before queueing into the crucible/i,
      ),
    ).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', {
      name: /track competitive score/i,
    });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    expect(checkbox).toBeChecked();

    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(startSession).toHaveBeenCalledWith({
        body: {
          characterId: 'char-100',
          userId: 'user-1',
          trackComp: true,
        },
        headers: {
          Authorization: 'Bearer access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'user-1',
        },
      });
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-100/sessions/sess-new',
      );
    });
  });

  it('disables the trigger button when characterId or userId is missing', () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <StartSessionDialog characterId="" userId="user-1" />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('button', { name: /start session/i }),
    ).toBeDisabled();
  });

  it('displays an error alert and toast while keeping dialog open when startSession API returns an error', async () => {
    vi.mocked(startSession).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Session already active' },
    } as Awaited<ReturnType<typeof startSession>>);

    const user = userEvent.setup();
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <StartSessionDialog
            characterId="char-100"
            userId="user-1"
            triggerLabel="Start First Session"
          />
        ),
      },
      startSessionActionRoute,
    ]);

    render(<RouterProvider router={router} />);

    await user.click(
      screen.getByRole('button', { name: /start first session/i }),
    );
    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Session already active',
      );
    });
    expect(toast.error).toHaveBeenCalledWith('Session already active');
  });

  it('closes dialog automatically after successful same-route redirect submission', async () => {
    vi.mocked(startSession).mockResolvedValueOnce({
      data: { id: 'sess-fireteam', userId: 'user-1', characterId: 'char-100' },
      error: undefined,
    } as Awaited<ReturnType<typeof startSession>>);

    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: '/fireteam',
          HydrateFallback: () => null,
          loader: async () => ({ ok: true }),
          element: (
            <StartSessionDialog
              characterId="char-100"
              userId="user-1"
              redirectTo="/fireteam"
              triggerLabel="Start a Session"
            />
          ),
        },
        startSessionActionRoute,
      ],
      {
        initialEntries: ['/fireteam'],
      },
    );

    render(<RouterProvider router={router} />);

    await user.click(
      await screen.findByRole('button', { name: /start a session/i }),
    );
    expect(
      screen.getByText(/configure tracking options before queueing/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(startSession).toHaveBeenCalledWith({
        body: {
          characterId: 'char-100',
          userId: 'user-1',
          trackComp: false,
        },
        headers: {
          Authorization: 'Bearer access-token',
          'X-Membership-ID': 'mem-primary',
          'X-User-ID': 'user-1',
        },
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/configure tracking options before queueing/i),
      ).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe('/fireteam');
    expect(
      screen.getByRole('button', { name: /start a session/i }),
    ).toBeVisible();
  });

  it('resets submitting lock if closed externally while a request is in flight', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    let resolveStart!: (val: Awaited<ReturnType<typeof startSession>>) => void;
    vi.mocked(startSession).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStart = resolve;
        }) as ReturnType<typeof startSession>,
    );

    function ControlledHarness() {
      const [isOpen, setIsOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setIsOpen(false)}>
            Force Close
          </button>
          <button type="button" onClick={() => setIsOpen(true)}>
            Force Open
          </button>
          <StartSessionDialog
            characterId="char-100"
            userId="user-1"
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            triggerLabel="Open Dialog"
          />
        </>
      );
    }

    const router = createMemoryRouter([
      {
        path: '/',
        element: <ControlledHarness />,
      },
      startSessionActionRoute,
    ]);

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /^start session$/i }));
    await user.click(
      screen.getByRole('button', { name: /force close/i, hidden: true }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText(/configure tracking options before queueing/i),
      ).not.toBeInTheDocument();
    });

    resolveStart({
      data: undefined,
      error: undefined,
    } as unknown as Awaited<ReturnType<typeof startSession>>);

    await user.click(screen.getByRole('button', { name: /force open/i }));
    expect(
      screen.getByText(/configure tracking options before queueing/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => {
      expect(
        screen.queryByText(/configure tracking options before queueing/i),
      ).not.toBeInTheDocument();
    });
  });
});
