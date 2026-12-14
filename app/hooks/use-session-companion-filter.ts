import { useCallback, useMemo } from 'react';
import { useOutletContext, useSearchParams } from 'react-router';
import type {
  Session,
  SessionCompanion,
  SessionLoadout,
  SessionMatch,
  SessionParticipant,
} from '~/api';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';
import type { TelemetrySummary } from '~/lib/metrics';
import { SESSION_LOADOUT_PARAM, SESSION_MODE_PARAM } from '~/lib/query-params';
import {
  type CompanionFilterMode,
  EXCLUDE_TEAMMATE_QUERY_PARAM,
  type ParsedCompanionFilters,
  TEAMMATE_QUERY_PARAM,
  filterSessionMatches,
  getNextCompanionFilterMode,
  parseCompanionFilters,
  resolveDetailCompanions,
} from '~/lib/session-companions';
import { getSessionMatchFilterOptions } from '~/lib/session-match-filters';

const EMPTY_COMPANION_FILTERS: ParsedCompanionFilters = {
  selectedUserIds: [],
  excludedUserIds: [],
  selectedCompanions: [],
  excludedCompanions: [],
};

export interface UseSessionCompanionFilterOptions {
  session?: Session;
  matches?: SessionMatch[];
  loadouts?: Record<string, SessionLoadout>;
  participants?: Record<string, SessionParticipant>;
  enabled?: boolean;
}

export interface SessionCompanionFilterState {
  sessionSummary?: TelemetrySummary;
  companions: SessionCompanion[];
  selectedUserIds: string[];
  excludedUserIds: string[];
  selectedCompanions: SessionCompanion[];
  excludedCompanions: SessionCompanion[];
  hasActiveFilter: boolean;
  hasModeOrLoadoutFilter: boolean;
  filteredMatches: SessionMatch[];
  filterSearch: string;
  matchFilters: {
    modes: ReadonlySet<string>;
    loadoutIds: ReadonlySet<string>;
    selectedMode: string;
    selectedLoadout: string;
  };
  toggleCompanion: (userId: string) => void;
  clearFilters: () => void;
}

function getCompanionMode(
  userId: string,
  selectedUserIds: string[],
  excludedUserIds: string[],
): CompanionFilterMode {
  if (selectedUserIds.includes(userId)) {
    return 'include';
  }
  if (excludedUserIds.includes(userId)) {
    return 'exclude';
  }
  return 'off';
}

export function useSessionCompanionFilter({
  session,
  matches,
  loadouts,
  participants,
  enabled = true,
}: UseSessionCompanionFilterOptions): SessionCompanionFilterState {
  const [searchParams, setSearchParams] = useSearchParams();

  const companions = useMemo(
    () =>
      enabled ? resolveDetailCompanions(session, matches, participants) : [],
    [enabled, session, matches, participants],
  );

  const {
    selectedUserIds,
    excludedUserIds,
    selectedCompanions,
    excludedCompanions,
  } = useMemo(
    () =>
      enabled
        ? parseCompanionFilters(searchParams, companions)
        : EMPTY_COMPANION_FILTERS,
    [enabled, searchParams, companions],
  );

  const { modes, loadoutIds } = useMemo(
    () => getSessionMatchFilterOptions(enabled ? matches : undefined, loadouts),
    [enabled, matches, loadouts],
  );
  const mode = searchParams.get(SESSION_MODE_PARAM) ?? '';
  const loadout = searchParams.get(SESSION_LOADOUT_PARAM) ?? '';
  const selectedMode = modes.has(mode) ? mode : '';
  const selectedLoadout = loadoutIds.has(loadout) ? loadout : '';
  const hasModeOrLoadoutFilter = Boolean(selectedMode || selectedLoadout);
  const hasActiveFilter =
    selectedCompanions.length > 0 || excludedCompanions.length > 0;

  const filteredMatches = useMemo(() => {
    if (!enabled || !matches || matches.length === 0) {
      return [];
    }
    const companionMatches = filterSessionMatches(
      matches,
      selectedCompanions,
      excludedCompanions,
      participants,
    );
    if (!selectedMode && !selectedLoadout) return companionMatches;
    return companionMatches.filter(
      (match) =>
        (!selectedMode || (match.mode || match.activity) === selectedMode) &&
        (!selectedLoadout ||
          (match.snapshotId === selectedLoadout &&
            hasMatchLoadoutConfidence(match.confidenceLevel))),
    );
  }, [
    enabled,
    matches,
    selectedCompanions,
    participants,
    excludedCompanions,
    selectedMode,
    selectedLoadout,
  ]);

  const toggleCompanion = useCallback(
    (userId: string) => {
      setSearchParams(
        (prev) => {
          const {
            selectedUserIds: prevSelected,
            excludedUserIds: prevExcluded,
          } = parseCompanionFilters(prev, companions);
          const currentMode = getCompanionMode(
            userId,
            prevSelected,
            prevExcluded,
          );
          const nextMode = getNextCompanionFilterMode(currentMode);

          const nextSelectedSet = new Set(prevSelected);
          const nextExcludedSet = new Set(prevExcluded);
          nextSelectedSet.delete(userId);
          nextExcludedSet.delete(userId);

          if (nextMode === 'include') {
            nextSelectedSet.add(userId);
          } else if (nextMode === 'exclude') {
            nextExcludedSet.add(userId);
          }

          const nextParams = new URLSearchParams(prev);
          nextParams.delete(TEAMMATE_QUERY_PARAM);
          nextParams.delete(EXCLUDE_TEAMMATE_QUERY_PARAM);
          const nextSelectedIds: string[] = [];
          const nextExcludedIds: string[] = [];
          for (const companion of companions) {
            if (nextSelectedSet.has(companion.userId)) {
              nextSelectedIds.push(companion.userId);
            } else if (nextExcludedSet.has(companion.userId)) {
              nextExcludedIds.push(companion.userId);
            }
          }
          if (nextSelectedIds.length > 0) {
            nextParams.set(TEAMMATE_QUERY_PARAM, nextSelectedIds.join(','));
          }
          if (nextExcludedIds.length > 0) {
            nextParams.set(
              EXCLUDE_TEAMMATE_QUERY_PARAM,
              nextExcludedIds.join(','),
            );
          }
          return nextParams;
        },
        {
          replace: true,
          preventScrollReset: true,
        },
      );
    },
    [companions, setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.delete(TEAMMATE_QUERY_PARAM);
        nextParams.delete(EXCLUDE_TEAMMATE_QUERY_PARAM);
        return nextParams;
      },
      {
        replace: true,
        preventScrollReset: true,
      },
    );
  }, [setSearchParams]);

  const filterSearch = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedUserIds.length > 0) {
      params.set(TEAMMATE_QUERY_PARAM, selectedUserIds.join(','));
    }
    if (excludedUserIds.length > 0) {
      params.set(EXCLUDE_TEAMMATE_QUERY_PARAM, excludedUserIds.join(','));
    }
    if (selectedMode) params.set(SESSION_MODE_PARAM, selectedMode);
    if (selectedLoadout) params.set(SESSION_LOADOUT_PARAM, selectedLoadout);
    return params.size > 0 ? `?${params.toString()}` : '';
  }, [selectedUserIds, excludedUserIds, selectedMode, selectedLoadout]);

  return useMemo(
    () => ({
      companions,
      selectedUserIds,
      excludedUserIds,
      selectedCompanions,
      excludedCompanions,
      hasActiveFilter,
      hasModeOrLoadoutFilter,
      filteredMatches,
      filterSearch,
      matchFilters: { modes, loadoutIds, selectedMode, selectedLoadout },
      toggleCompanion,
      clearFilters,
    }),
    [
      companions,
      selectedUserIds,
      excludedUserIds,
      selectedCompanions,
      excludedCompanions,
      hasActiveFilter,
      hasModeOrLoadoutFilter,
      filteredMatches,
      filterSearch,
      modes,
      loadoutIds,
      selectedMode,
      selectedLoadout,
      toggleCompanion,
      clearFilters,
    ],
  );
}

export function useSessionOutletCompanionFilter(
  options: Omit<UseSessionCompanionFilterOptions, 'enabled'>,
): SessionCompanionFilterState {
  const outletContext = useOutletContext<SessionCompanionFilterState | null>();
  const fallback = useSessionCompanionFilter({
    ...options,
    enabled: !outletContext,
  });
  return outletContext ?? fallback;
}
