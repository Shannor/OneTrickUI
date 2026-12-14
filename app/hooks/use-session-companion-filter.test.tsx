import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Session, SessionParticipant } from '~/api';
import {
  makeSessionCompanion,
  makeSessionMatch,
} from '~/test/session-fixtures';

import {
  type SessionCompanionFilterState,
  useSessionCompanionFilter,
  useSessionOutletCompanionFilter,
} from './use-session-companion-filter';

function createWrapper(initialEntries: string[]) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
    );
  };
}

const mockSession = {
  id: 'sess-1',
  userId: 'user-owner',
  characterId: 'char-owner',
  summary: {
    totalMatches: 3,
    companions: [
      {
        userId: 'user-a',
        displayName: 'Alpha',
        sharedMatches: 2,
        wins: 2,
        losses: 0,
        sessions: [
          {
            sessionId: 'sess-a',
            characterId: 'char-a',
            sharedMatches: 2,
          },
        ],
      },
      {
        userId: 'user-b',
        displayName: 'Bravo',
        sharedMatches: 2,
        wins: 1,
        losses: 1,
        sessions: [
          {
            sessionId: 'sess-b',
            characterId: 'char-b',
            sharedMatches: 2,
          },
        ],
      },
    ],
  },
} as unknown as Session;

const mockParticipants: Record<string, SessionParticipant> = {
  'char-a': { userId: 'user-a', characterId: 'char-a', displayName: 'Alpha' },
  'char-b': { userId: 'user-b', characterId: 'char-b', displayName: 'Bravo' },
};

const mockMatches = [
  makeSessionMatch({ id: 'm1', companions: [makeSessionCompanion('char-a')] }),
  makeSessionMatch({
    id: 'm2',
    companions: [
      makeSessionCompanion('char-a'),
      makeSessionCompanion('char-b'),
    ],
  }),
  makeSessionMatch({ id: 'm3', companions: [makeSessionCompanion('char-b')] }),
  makeSessionMatch({ id: 'm4-solo' }),
];

describe('useSessionCompanionFilter', () => {
  it('derives companions from verified matches before a summary is available', () => {
    const matches = [
      ...mockMatches,
      makeSessionMatch({
        id: 'private',
        isPrivate: true,
        companions: [makeSessionCompanion('char-a')],
      }),
    ];
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: { ...mockSession, summary: undefined },
          matches,
          participants: mockParticipants,
        }),
      { wrapper: createWrapper(['/sessions/sess-1?teammate=user-a']) },
    );

    expect(
      result.current.companions.map(({ userId, sharedMatches }) => ({
        userId,
        sharedMatches,
      })),
    ).toEqual([
      { userId: 'user-a', sharedMatches: 2 },
      { userId: 'user-b', sharedMatches: 2 },
    ]);
    expect(result.current.filteredMatches.map(({ id }) => id)).toEqual([
      'm1',
      'm2',
    ]);
  });

  it('supports toggling single and multiple teammates with AND filtering and clearing', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      { wrapper: createWrapper(['/sessions/sess-1']) },
    );

    expect(result.current.companions).toHaveLength(2);
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.filteredMatches).toHaveLength(4);
    expect(result.current.filterSearch).toBe('');

    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual([
      'm1',
      'm2',
    ]);
    expect(result.current.filterSearch).toBe('?teammate=user-a');

    act(() => {
      result.current.toggleCompanion('user-b');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a', 'user-b']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual(['m2']);
    expect(result.current.filterSearch).toBe('?teammate=user-a%2Cuser-b');

    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.filteredMatches).toHaveLength(4);
    expect(result.current.filterSearch).toBe('');
  });

  it('ignores unknown teammate IDs from URL search params', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?teammate=unknown&teammate=user-b',
        ]),
      },
    );

    expect(result.current.selectedUserIds).toEqual(['user-b']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual([
      'm2',
      'm3',
    ]);
  });

  it('prefers parent Outlet context when mounted inside Session layout', () => {
    const sharedState: SessionCompanionFilterState = {
      companions: mockSession.summary?.companions ?? [],
      selectedUserIds: ['user-a'],
      excludedUserIds: [],
      selectedCompanions: [mockSession.summary!.companions![0]],
      excludedCompanions: [],
      hasActiveFilter: true,
      hasModeOrLoadoutFilter: false,
      filteredMatches: [mockMatches[0]],
      filterSearch: '?teammate=user-a',
      matchFilters: {
        modes: new Set(),
        loadoutIds: new Set(),
        selectedMode: '',
        selectedLoadout: '',
      },
      toggleCompanion: vi.fn(),
      clearFilters: vi.fn(),
    };

    function OutletWrapper({ children }: { children: ReactNode }) {
      return (
        <MemoryRouter initialEntries={['/sessions/sess-1']}>
          <Routes>
            <Route element={<Outlet context={sharedState} />}>
              <Route path="/sessions/sess-1" element={children} />
            </Route>
          </Routes>
        </MemoryRouter>
      );
    }

    const { result } = renderHook(
      () =>
        useSessionOutletCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      { wrapper: OutletWrapper },
    );

    expect(result.current).toBe(sharedState);
  });

  it('cycles Off -> Include -> Exclude -> Off per companion and supports solo and mixed filters', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      { wrapper: createWrapper(['/sessions/sess-1']) },
    );

    // First click on Alpha -> Include
    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.excludedUserIds).toEqual([]);
    expect(result.current.hasActiveFilter).toBe(true);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual([
      'm1',
      'm2',
    ]);
    expect(result.current.filterSearch).toBe('?teammate=user-a');

    // Click Bravo twice -> Exclude Bravo while Alpha is included (with A, without B)
    act(() => {
      result.current.toggleCompanion('user-b');
    });
    act(() => {
      result.current.toggleCompanion('user-b');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual(['m1']);
    expect(result.current.filterSearch).toBe(
      '?teammate=user-a&excludeTeammate=user-b',
    );

    // Second click on Alpha -> Exclude Alpha (both excluded in canonical order -> solo only)
    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.excludedUserIds).toEqual(['user-a', 'user-b']);
    expect(result.current.excludedCompanions.map((c) => c.displayName)).toEqual(
      ['Alpha', 'Bravo'],
    );
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual([
      'm4-solo',
    ]);
    expect(result.current.filterSearch).toBe(
      '?excludeTeammate=user-a%2Cuser-b',
    );

    // Third click on Alpha -> Off (only Bravo excluded)
    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual([
      'm1',
      'm4-solo',
    ]);

    // Clear removes all included and excluded filters
    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.excludedUserIds).toEqual([]);
    expect(result.current.hasActiveFilter).toBe(false);
    expect(result.current.filteredMatches).toHaveLength(4);
    expect(result.current.filterSearch).toBe('');
  });

  it('enforces mutual exclusivity and ignores unknown excluded IDs from URL params', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?teammate=user-a&excludeTeammate=user-a&excludeTeammate=user-b&excludeTeammate=unknown',
        ]),
      },
    );

    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredMatches.map((a) => a.id)).toEqual(['m1']);
  });

  it('ignores a bookmarked loadout or mode that is no longer available', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
          loadouts: {},
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?loadout=merged-away&mode=removed',
        ]),
      },
    );

    expect(result.current.filteredMatches).toEqual(mockMatches);
    expect(result.current.hasModeOrLoadoutFilter).toBe(false);
    expect(result.current.filterSearch).toBe('');
  });

  it('keeps companion arrays in canonical order even when URL params are reversed', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?excludeTeammate=user-b&excludeTeammate=user-a',
        ]),
      },
    );

    expect(result.current.excludedUserIds).toEqual(['user-a', 'user-b']);
    expect(result.current.excludedCompanions.map((c) => c.displayName)).toEqual(
      ['Alpha', 'Bravo'],
    );
  });

  it('preserves unrelated query params when toggling and clearing via functional search param updates', () => {
    const { result } = renderHook(
      () => ({
        filter: useSessionCompanionFilter({
          session: mockSession,
          matches: mockMatches,
          participants: mockParticipants,
        }),
        location: useLocation(),
      }),
      { wrapper: createWrapper(['/sessions/sess-1?foo=bar']) },
    );

    act(() => {
      result.current.filter.toggleCompanion('user-b');
    });
    act(() => {
      result.current.filter.toggleCompanion('user-a');
    });
    expect(result.current.filter.selectedUserIds).toEqual(['user-a', 'user-b']);
    expect(result.current.location.search).toBe(
      '?foo=bar&teammate=user-a%2Cuser-b',
    );

    act(() => {
      result.current.filter.clearFilters();
    });
    expect(result.current.filter.selectedUserIds).toEqual([]);
    expect(result.current.filter.excludedUserIds).toEqual([]);
    expect(result.current.location.search).toBe('?foo=bar');
  });
});
