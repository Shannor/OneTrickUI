import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '~/components/ui/tooltip';
import { createProfileTestRouter } from '~/test/router-helpers';

import { SessionHeaderActions } from './session-header-actions';

describe('SessionHeaderActions', () => {
  function renderActions({
    isOwner,
    ...props
  }: Parameters<typeof SessionHeaderActions>[0] & { isOwner: boolean }) {
    const router = createProfileTestRouter(
      <TooltipProvider>
        <SessionHeaderActions {...props} />
      </TooltipProvider>,
      isOwner,
    );
    return render(<RouterProvider router={router} />);
  }

  it('renders share button and trash icon for owner', () => {
    renderActions({
      isOwner: true,
      isCurrent: false,
      sessionId: 'sess-1',
      sessionName: 'Test Session',
      shareUrl: 'https://example.com/share',
    });

    expect(screen.getByRole('button', { name: /share/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /delete session/i }),
    ).toBeInTheDocument();
  });

  it('renders stop session button when owner and session is current', () => {
    renderActions({
      isOwner: true,
      isCurrent: true,
      sessionId: 'sess-1',
      sessionName: 'Test Session',
      characterId: 'char-1',
      shareUrl: 'https://example.com/share',
    });

    const stopButton = screen.getByRole('button', { name: /stop session/i });
    expect(stopButton).toBeInTheDocument();
  });

  it('does not render delete or stop session for non-owner', () => {
    renderActions({
      isOwner: false,
      isCurrent: true,
      sessionId: 'sess-1',
      sessionName: 'Test Session',
      shareUrl: 'https://example.com/share',
    });

    expect(screen.getByRole('button', { name: /share/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /delete session/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /stop session/i }),
    ).not.toBeInTheDocument();
  });

  it.each([
    [true, true, true],
    [false, true, false],
    [true, false, false],
  ])(
    'gates Track Comp for active=%s and eligible=%s',
    (isCurrent, canTrackComp, visible) => {
      renderActions({
        isOwner: false,
        isCurrent,
        canTrackComp,
        sessionId: 'sess-1',
        shareUrl: 'https://example.com/share',
      });

      expect(
        Boolean(screen.queryByRole('button', { name: 'Track Comp' })),
      ).toBe(visible);
    },
  );

  it('copies share link when share button is clicked', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.spyOn(navigator.clipboard, 'writeText');

    renderActions({
      isOwner: false,
      isCurrent: false,
      sessionId: 'sess-1',
      shareUrl: 'https://d2onetrick.com/share/sess-1',
    });

    const shareButton = screen.getByRole('button', { name: /share/i });
    await user.click(shareButton);

    expect(writeTextMock).toHaveBeenCalledWith(
      'https://d2onetrick.com/share/sess-1',
    );
  });
});
