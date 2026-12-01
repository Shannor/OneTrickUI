import { useCallback, useMemo } from 'react';
import { useOutletContext, useSearchParams } from 'react-router';
import type {
  Aggregate,
  Session,
  SessionCompanion,
  SessionParticipant,
} from '~/api';
import {
  type CompanionFilterMode,
  EXCLUDE_TEAMMATE_QUERY_PARAM,
  type ParsedCompanionFilters,
  TEAMMATE_QUERY_PARAM,
  filterAggregatesByCompanions,
  getNextCompanionFilterMode,
  parseCompanionFilters,
  resolveSessionCompanions,
} from '~/lib/session-companions';

const EMPTY_COMPANION_FILTERS: ParsedCompanionFilters = {
  selectedUserIds: [],
  excludedUserIds: [],
  selectedCompanions: [],
  excludedCompanions: [],
};

export interface UseSessionCompanionFilterOptions {
  session?: Session;
  aggregates?: Aggregate[];
  participants?: Record<string, SessionParticipant>;
  characterId: string;
  enabled?: boolean;
}

export interface SessionCompanionFilterState {
  companions: SessionCompanion[];
  selectedUserIds: string[];
  excludedUserIds: string[];
  selectedCompanions: SessionCompanion[];
  excludedCompanions: SessionCompanion[];
  hasActiveFilter: boolean;
  filteredAggregates: Aggregate[];
  teammateSearch: string;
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
  aggregates,
  participants,
  characterId,
  enabled = true,
}: UseSessionCompanionFilterOptions): SessionCompanionFilterState {
  const [searchParams, setSearchParams] = useSearchParams();

  const companions = useMemo(
    () =>
      enabled
        ? resolveSessionCompanions(
            session,
            aggregates,
            participants,
            characterId,
          )
        : [],
    [enabled, session, aggregates, participants, characterId],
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

  const hasActiveFilter =
    selectedCompanions.length > 0 || excludedCompanions.length > 0;

  const filteredAggregates = useMemo(() => {
    if (!enabled || !aggregates || aggregates.length === 0) {
      return [];
    }
    return filterAggregatesByCompanions(
      aggregates,
      characterId,
      selectedCompanions,
      participants,
      excludedCompanions,
    );
  }, [
    enabled,
    aggregates,
    characterId,
    selectedCompanions,
    participants,
    excludedCompanions,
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

  const teammateSearch = useMemo(() => {
    if (
      !enabled ||
      (selectedUserIds.length === 0 && excludedUserIds.length === 0)
    ) {
      return '';
    }
    const params = new URLSearchParams();
    if (selectedUserIds.length > 0) {
      params.set(TEAMMATE_QUERY_PARAM, selectedUserIds.join(','));
    }
    if (excludedUserIds.length > 0) {
      params.set(EXCLUDE_TEAMMATE_QUERY_PARAM, excludedUserIds.join(','));
    }
    return `?${params.toString()}`;
  }, [enabled, selectedUserIds, excludedUserIds]);

  return useMemo(
    () => ({
      companions,
      selectedUserIds,
      excludedUserIds,
      selectedCompanions,
      excludedCompanions,
      hasActiveFilter,
      filteredAggregates,
      teammateSearch,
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
      filteredAggregates,
      teammateSearch,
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
