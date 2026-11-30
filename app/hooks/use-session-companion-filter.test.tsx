import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Aggregate, Session, SessionParticipant } from '~/api';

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

const makeAgg = (id: string, charIds: string[]): Aggregate => {
  const performance: Record<string, unknown> = {
    'char-owner': {
      playerStats: {
        fireTeamId: { value: 99, displayValue: '99' },
        team: { value: 18, displayValue: '18' },
        standing: { value: 0, displayValue: 'Victory' },
      },
    },
  };
  for (const cid of charIds) {
    performance[cid] = {
      playerStats: {
        fireTeamId: { value: 99, displayValue: '99' },
        team: { value: 18, displayValue: '18' },
        standing: { value: 0, displayValue: 'Victory' },
      },
    };
  }
  return {
    id,
    activityDetails: { instanceId: id, isPrivate: false },
    snapshotLinks: {},
    performance,
  } as unknown as Aggregate;
};

const mockAggregates = [
  makeAgg('m1', ['char-a']),
  makeAgg('m2', ['char-a', 'char-b']),
  makeAgg('m3', ['char-b']),
  makeAgg('m4-solo', []),
];

describe('useSessionCompanionFilter', () => {
  it('supports toggling single and multiple teammates with AND filtering and clearing', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
        }),
      { wrapper: createWrapper(['/sessions/sess-1']) },
    );

    expect(result.current.companions).toHaveLength(2);
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.filteredAggregates).toHaveLength(4);
    expect(result.current.teammateSearch).toBe('');

    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual([
      'm1',
      'm2',
    ]);
    expect(result.current.teammateSearch).toBe('?teammate=user-a');

    act(() => {
      result.current.toggleCompanion('user-b');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a', 'user-b']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual(['m2']);
    expect(result.current.teammateSearch).toBe(
      '?teammate=user-a&teammate=user-b',
    );

    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.filteredAggregates).toHaveLength(4);
    expect(result.current.teammateSearch).toBe('');
  });

  it('ignores unknown teammate IDs from URL search params', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?teammate=unknown&teammate=user-b',
        ]),
      },
    );

    expect(result.current.selectedUserIds).toEqual(['user-b']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual([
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
      filteredAggregates: [mockAggregates[0]],
      teammateSearch: '?teammate=user-a',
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
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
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
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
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
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual([
      'm1',
      'm2',
    ]);
    expect(result.current.teammateSearch).toBe('?teammate=user-a');

    // Click Bravo twice -> Exclude Bravo while Alpha is included (with A, without B)
    act(() => {
      result.current.toggleCompanion('user-b');
    });
    act(() => {
      result.current.toggleCompanion('user-b');
    });
    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual(['m1']);
    expect(result.current.teammateSearch).toBe(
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
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual([
      'm4-solo',
    ]);
    expect(result.current.teammateSearch).toBe(
      '?excludeTeammate=user-a&excludeTeammate=user-b',
    );

    // Third click on Alpha -> Off (only Bravo excluded)
    act(() => {
      result.current.toggleCompanion('user-a');
    });
    expect(result.current.selectedUserIds).toEqual([]);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual([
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
    expect(result.current.filteredAggregates).toHaveLength(4);
    expect(result.current.teammateSearch).toBe('');
  });

  it('enforces mutual exclusivity and ignores unknown excluded IDs from URL params', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
        }),
      {
        wrapper: createWrapper([
          '/sessions/sess-1?teammate=user-a&excludeTeammate=user-a&excludeTeammate=user-b&excludeTeammate=unknown',
        ]),
      },
    );

    expect(result.current.selectedUserIds).toEqual(['user-a']);
    expect(result.current.excludedUserIds).toEqual(['user-b']);
    expect(result.current.filteredAggregates.map((a) => a.id)).toEqual(['m1']);
  });

  it('keeps companion arrays in canonical order even when URL params are reversed', () => {
    const { result } = renderHook(
      () =>
        useSessionCompanionFilter({
          session: mockSession,
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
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
          aggregates: mockAggregates,
          participants: mockParticipants,
          characterId: 'char-owner',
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
      '?foo=bar&teammate=user-a&teammate=user-b',
    );

    act(() => {
      result.current.filter.clearFilters();
    });
    expect(result.current.filter.selectedUserIds).toEqual([]);
    expect(result.current.filter.excludedUserIds).toEqual([]);
    expect(result.current.location.search).toBe('?foo=bar');
  });
});
