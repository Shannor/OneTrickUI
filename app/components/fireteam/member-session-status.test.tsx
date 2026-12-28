import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { FireteamMember } from '~/api';
import type {
  FireteamMemberView,
  MemberSessionData,
} from '~/lib/fireteam-sessions';

import { FireteamContext, type FireteamContextValue } from './fireteam-context';
import { FireteamMemberProvider } from './fireteam-member-context';
import {
  ActiveMemberSession,
  InactiveMemberSession,
  MemberSessionStatus,
} from './member-session-status';

const mockPendingSession: MemberSessionData = {
  id: 'sess-123',
  userId: 'user-1',
  characterId: 'char-100',
  name: 'PvP Trials Grind',
  status: 'pending',
  aggregateIds: ['g1', 'g2', 'g3'],
};

const mockMember: FireteamMember = {
  id: 'user-1',
  membershipId: 'mem-1',
  displayName: 'GuardianOne',
  characters: [],
};

function renderWithContext(viewOverrides: Partial<FireteamMemberView> = {}) {
  const view: FireteamMemberView = {
    member: mockMember,
    memberKey: 'user-1',
    isRegistered: true,
    defaultCharId: 'char-100',
    effectiveCharId: 'char-100',
    isAutoTarget: false,
    isPinned: false,
    activeSessions: [],
    isSelectedCharActive: false,
    hasAnyActive: false,
    isReadyToStart: true,
    isSelectedForBulk: true,
    ...viewOverrides,
  };

  const ctx: FireteamContextValue = {
    memberViews: [view],
    memberNames: { 'user-1': 'GuardianOne' },
    selectedTargets: [],
    unregisteredCount: 0,
    compUpgradeCount: 0,
    selectedCompUpgradeCount: 0,
    readyCount: 1,
    activeHeaderCount: 0,
    activeSelectedCount: 0,
    trackComp: false,
    setTrackComp: vi.fn(),
    isBulkSubmitting: false,
    isSubmitting: false,
    cooldownSecondsRemaining: 0,
    submitBulkStart: vi.fn(),
    dismissResults: vi.fn(),
    toggleMemberBulkSelect: vi.fn(),
    selectMemberCharacter: vi.fn(),
  };

  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <FireteamContext.Provider value={ctx}>
          <FireteamMemberProvider view={view}>
            <MemberSessionStatus />
          </FireteamMemberProvider>
        </FireteamContext.Provider>
      ),
    },
  ]);

  return render(<RouterProvider router={router} />);
}

describe('ActiveMemberSession', () => {
  it('shows Track Comp only for an active session without Competitive tracking', () => {
    const { unmount } = renderWithContext({
      selectedActiveSession: mockPendingSession,
    });
    expect(
      screen.getByRole('button', { name: 'Track Comp' }),
    ).toBeInTheDocument();
    unmount();

    renderWithContext({
      selectedActiveSession: { ...mockPendingSession, trackComp: true },
    });
    expect(
      screen.queryByRole('button', { name: 'Track Comp' }),
    ).not.toBeInTheDocument();
  });

  it('renders active session badge, title, started time and link without a match count badge', () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <ActiveMemberSession
            session={{
              ...mockPendingSession,
              startedAt: new Date(Date.now() - 5 * 60 * 1000),
            }}
            userId="user-1"
            characterId="char-100"
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Active Session')).toBeInTheDocument();
    expect(
      screen.getByText('Active Session').closest('[data-status="active"]'),
    ).toBeInTheDocument();
    expect(screen.getByText('PvP Trials Grind')).toBeInTheDocument();
    expect(screen.getByText(/Started .* ago/i)).toBeInTheDocument();
    expect(screen.queryByText(/games?/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/match(es)?/i)).not.toBeInTheDocument();

    const link = screen.getByRole('link', { name: /view live session/i });
    expect(link).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-100/sessions/sess-123',
    );
  });

  it('does not render a count badge or Current Session fallback when started with empty aggregateIds and no name', () => {
    const newlyStartedSession: MemberSessionData = {
      id: 'sess-new-1',
      userId: 'user-1',
      characterId: 'char-100',
      status: 'pending',
      startedAt: new Date(Date.now() - 10 * 1000),
      aggregateIds: [],
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <ActiveMemberSession
            session={newlyStartedSession}
            bulkOutcome="started"
            userId="user-1"
            characterId="char-100"
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Active Session')).toBeInTheDocument();
    expect(screen.getByText(/Started .* ago/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 games/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Current Session')).not.toBeInTheDocument();
  });

  it('renders starting Competitive division on active fireteam member session when compTracking is enabled', () => {
    const activeCompSession: MemberSessionData = {
      ...mockPendingSession,
      compTracking: {
        enabled: true,
        start: {
          divisionName: 'Adept II',
          points: 7640,
          stepIndex: 27,
        },
      },
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <ActiveMemberSession
            session={activeCompSession}
            userId="user-1"
            characterId="char-100"
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Comp')).toBeInTheDocument();
    expect(screen.getByText(/Adept II/)).toBeInTheDocument();
    expect(screen.getByText('(7,640)')).toBeInTheDocument();
  });

  it('renders active session from GET /fireteam without aggregateIds using startedAt and trackComp', () => {
    const lightweightSession: MemberSessionData = {
      id: 'sess-ft-1',
      userId: 'user-1',
      characterId: 'char-100',
      status: 'pending',
      startedAt: new Date(Date.now() - 5 * 60 * 1000),
      trackComp: true,
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <ActiveMemberSession
            session={lightweightSession}
            bulkOutcome="started"
            userId="user-1"
            characterId="char-100"
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Active Session')).toBeInTheDocument();
    expect(
      screen.getByText('Active Session').closest('[data-status="active"]'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Started .* ago/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 games/i)).not.toBeInTheDocument();
    expect(screen.getByText('Comp')).toBeInTheDocument();
    expect(screen.getByText('Tracking')).toBeInTheDocument();
    expect(screen.getByText('Started via Fireteam')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view live session/i }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-100/sessions/sess-ft-1');
  });
});

describe('InactiveMemberSession', () => {
  it('renders inactive status without a redundant per-card Start a Session button', () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: <InactiveMemberSession userId="user-1" />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Inactive')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /start a session/i }),
    ).not.toBeInTheDocument();
  });

  it.each([true, false])(
    'renders the other character session and gates Track Comp when tracking=%s',
    (trackComp) => {
      const otherActive: MemberSessionData = {
        id: 'sess-warlock',
        userId: 'user-1',
        characterId: 'char-warlock',
        status: 'pending',
        trackComp,
      };

      const router = createMemoryRouter([
        {
          path: '/',
          element: (
            <InactiveMemberSession
              otherActiveSession={otherActive}
              otherActiveCharacterClass="Warlock"
              userId="user-1"
            />
          ),
        },
      ]);

      render(<RouterProvider router={router} />);

      expect(screen.getByText('Active session on Warlock')).toBeInTheDocument();
      expect(
        screen
          .getByText('Active session on Warlock')
          .closest('[data-status="active-other"]'),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /^view$/i })).toHaveAttribute(
        'href',
        '/profile/user-1/c/char-warlock/sessions/sess-warlock',
      );
      const button = screen.queryByRole('button', { name: 'Track Comp' });
      if (trackComp) {
        expect(button).not.toBeInTheDocument();
      } else {
        expect(
          button?.closest('form')?.elements.namedItem('sessionId'),
        ).toHaveValue('sess-warlock');
      }
    },
  );
});

describe('MemberSessionStatus', () => {
  it('delegates to ActiveMemberSession when selectedActiveSession is pending in context', () => {
    renderWithContext({
      selectedActiveSession: mockPendingSession,
      isSelectedCharActive: true,
    });

    expect(screen.getByText('Active Session')).toBeInTheDocument();
    expect(
      screen.getByText('Active Session').closest('[data-status="active"]'),
    ).toBeInTheDocument();
    expect(screen.getByText('PvP Trials Grind')).toBeInTheDocument();
  });

  it('delegates to InactiveMemberSession when selected character has no active session', () => {
    renderWithContext({ selectedActiveSession: undefined });

    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });
});
