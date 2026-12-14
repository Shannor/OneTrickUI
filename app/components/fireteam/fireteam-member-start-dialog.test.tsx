import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FireteamMemberStartDialog } from './fireteam-member-start-dialog';
import type { FireteamMemberStartController } from './use-fireteam-bulk-start';

describe('FireteamMemberStartDialog', () => {
  it('delegates single-member start submission with trackComp and closes on success', async () => {
    const user = userEvent.setup();
    const submit = vi.fn((_target, _trackComp, callbacks) => {
      callbacks?.onSettled?.();
      callbacks?.onSuccess?.();
    });
    const memberStart: FireteamMemberStartController = {
      state: 'idle',
      submit,
      clearError: vi.fn(),
    };

    render(
      <FireteamMemberStartDialog
        userId="user-2"
        characterId="char-2-warlock"
        memberStart={memberStart}
      />,
    );

    await user.click(screen.getByRole('button', { name: /start a session/i }));
    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );
    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    expect(submit).toHaveBeenCalledWith(
      { userId: 'user-2', characterId: 'char-2-warlock' },
      true,
      expect.any(Object),
    );
    await waitFor(() => {
      expect(
        screen.queryByText(/configure tracking options before queueing/i),
      ).not.toBeInTheDocument();
    });
  });

  it('displays retry guidance alert only for the matching member target and clears error on close', async () => {
    const user = userEvent.setup();
    const clearError = vi.fn();
    const memberStart: FireteamMemberStartController = {
      state: 'idle',
      targetKey: 'user-3:char-3-warlock',
      data: {
        ok: false,
        error: 'target user is not in your current fireteam',
      },
      submit: vi.fn(),
      clearError,
    };

    render(
      <FireteamMemberStartDialog
        userId="user-3"
        characterId="char-3-warlock"
        memberStart={memberStart}
      />,
    );

    await user.click(screen.getByRole('button', { name: /start a session/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /teammate was not detected in your current destiny 2 fireteam/i,
    );

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(clearError).toHaveBeenCalledTimes(1);
  });
});
