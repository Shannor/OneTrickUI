import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { FireteamSessionResult } from '~/api';

import {
  BulkStartErrorAlert,
  BulkStartResultsSummary,
} from './bulk-start-results';
import { FireteamContext, type FireteamContextValue } from './fireteam-context';

function makeContextValue(
  overrides: Partial<FireteamContextValue> = {},
): FireteamContextValue {
  return {
    memberViews: [],
    memberNames: {},
    selectedTargets: [],
    unregisteredCount: 0,
    compUpgradeCount: 0,
    selectedCompUpgradeCount: 0,
    readyCount: 0,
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
    ...overrides,
  };
}

describe('BulkStartErrorAlert', () => {
  it('renders nothing when errorMessage is absent', () => {
    const value = makeContextValue();
    render(
      <FireteamContext.Provider value={value}>
        <BulkStartErrorAlert />
      </FireteamContext.Provider>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders alert text when errorMessage is provided', () => {
    const value = makeContextValue({
      errorMessage: 'Target user is not in your fireteam',
    });
    render(
      <FireteamContext.Provider value={value}>
        <BulkStartErrorAlert />
      </FireteamContext.Provider>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Target user is not in your fireteam',
    );
  });
});

describe('BulkStartResultsSummary', () => {
  it('distinguishes an already-enabled session from a stale upgrade without a session link', () => {
    const value = makeContextValue({
      visibleResults: [
        { userId: 'u1', characterId: 'c1', outcome: 'stale_session' },
        {
          userId: 'u2',
          characterId: 'c2',
          outcome: 'comp_tracking_already_enabled',
          session: {
            id: 'sess-2',
            userId: 'u2',
            characterId: 'c2',
            status: 'pending',
            startedAt: new Date('2026-11-25T00:05:00.000Z'),
            aggregateIds: [],
            compTracking: { enabled: true },
          },
        },
      ],
      memberNames: { u1: 'Alpha', u2: 'Bravo' },
    });
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <FireteamContext.Provider value={value}>
            <BulkStartResultsSummary />
          </FireteamContext.Provider>
        ),
      },
    ]);
    render(<RouterProvider router={router} />);

    expect(screen.getByRole('status')).toHaveTextContent(
      '1 already tracking Competitive, 1 session is no longer active.',
    );
    expect(
      screen.getByText('Alpha · Session no longer active'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /alpha/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: /bravo.*already tracking competitive/i,
      }),
    ).toHaveAttribute('href', '/profile/u2/c/c2/sessions/sess-2');
  });

  it('renders per-member started and skipped_active results with session links and dismiss action', async () => {
    const user = userEvent.setup();
    const results: FireteamSessionResult[] = [
      {
        userId: 'u1',
        characterId: 'c1',
        outcome: 'skipped_active',
        session: {
          id: 'sess-1',
          userId: 'u1',
          characterId: 'c1',
          startedAt: new Date('2026-11-25T00:00:00.000Z'),
          status: 'pending',
          aggregateIds: [],
        },
      },
      {
        userId: 'u2',
        characterId: 'c2',
        outcome: 'started',
        session: {
          id: 'sess-2',
          userId: 'u2',
          characterId: 'c2',
          startedAt: new Date('2026-11-25T00:05:00.000Z'),
          status: 'pending',
          aggregateIds: [],
        },
      },
    ];

    const value = makeContextValue({
      visibleResults: results,
      memberNames: { u1: 'Alpha', u2: 'Bravo' },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <FireteamContext.Provider value={value}>
            <BulkStartResultsSummary />
          </FireteamContext.Provider>
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByText('Started 1 session; skipped 1 already active.'),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /alpha.*skipped \(active\)/i }),
    ).toHaveAttribute('href', '/profile/u1/c/c1/sessions/sess-1');

    expect(
      screen.getByRole('link', { name: /bravo.*started/i }),
    ).toHaveAttribute('href', '/profile/u2/c/c2/sessions/sess-2');

    const dismissButton = screen.getByRole('button', {
      name: /dismiss results/i,
    });
    await user.click(dismissButton);
    expect(value.dismissResults).toHaveBeenCalledTimes(1);
  });
});
