import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from '~/components/ui/sonner';

import { FireteamMemberStartDialog } from './fireteam-member-start-dialog';

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('FireteamMemberStartDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits single member target with mockScenario and trackComp to /action/start-fireteam-sessions and reports results', async () => {
    const user = userEvent.setup();
    const onSessionResults = vi.fn();
    const actionSpy = vi.fn(async ({ request }: { request: Request }) => {
      const formData = await request.formData();
      expect(JSON.parse(String(formData.get('members')))).toEqual([
        { userId: 'user-2', characterId: 'char-2-warlock' },
      ]);
      expect(formData.get('trackComp')).toBe('true');
      expect(formData.get('mockScenario')).toBe('mixed');

      return {
        ok: true,
        results: [
          {
            userId: 'user-2',
            characterId: 'char-2-warlock',
            outcome: 'started',
            session: {
              id: 'sess-direct-2',
              userId: 'user-2',
              characterId: 'char-2-warlock',
              status: 'pending',
              compTracking: { enabled: true },
            },
          },
        ],
      };
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <FireteamMemberStartDialog
            userId="user-2"
            characterId="char-2-warlock"
            devMockScenario="mixed"
            onSessionResults={onSessionResults}
          />
        ),
      },
      {
        path: '/action/start-fireteam-sessions',
        action: actionSpy,
      },
    ]);

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /start a session/i }));
    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );
    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(onSessionResults).toHaveBeenCalledTimes(1);
    });
    expect(toast.success).toHaveBeenCalledWith('Started 1 fireteam session.');
    await waitFor(() => {
      expect(
        screen.queryByText(/configure tracking options before queueing/i),
      ).not.toBeInTheDocument();
    });
  });

  it('keeps dialog open and surfaces error alert and toast when /action/start-fireteam-sessions fails', async () => {
    const user = userEvent.setup();
    const onSessionResults = vi.fn();

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <FireteamMemberStartDialog
            userId="user-3"
            characterId="char-3-warlock"
            onSessionResults={onSessionResults}
          />
        ),
      },
      {
        path: '/action/start-fireteam-sessions',
        action: async () => ({
          ok: false,
          error: 'target user is not in your current fireteam',
        }),
      },
    ]);

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /start a session/i }));
    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /teammate was not detected in your current destiny 2 fireteam/i,
      );
    });
    expect(toast.error).toHaveBeenCalledWith(
      'Teammate was not detected in your current Destiny 2 fireteam. If they are swapping Guardians or loading in, wait a moment and try again.',
    );
    expect(onSessionResults).not.toHaveBeenCalled();
  });
});
