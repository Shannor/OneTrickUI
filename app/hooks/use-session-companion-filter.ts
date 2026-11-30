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
  TEAMMATE_QUERY_PARAM,
  filterAggregatesByCompanions,
  getNextCompanionFilterMode,
  parseExcludedTeammateIds,
  parseSelectedTeammateIds,
  resolveSessionCompanions,
} from '~/lib/session-companions';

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

  const selectedUserIds = useMemo(
    () => (enabled ? parseSelectedTeammateIds(searchParams, companions) : []),
    [enabled, searchParams, companions],
  );

  const excludedUserIds = useMemo(
    () => (enabled ? parseExcludedTeammateIds(searchParams, companions) : []),
    [enabled, searchParams, companions],
  );

  const companionsByUserId = useMemo(
    () => new Map(companions.map((c) => [c.userId, c])),
    [companions],
  );

  const selectedCompanions = useMemo(() => {
    if (!enabled || selectedUserIds.length === 0) {
      return [];
    }
    return selectedUserIds
      .map((userId) => companionsByUserId.get(userId))
      .filter((c): c is SessionCompanion => Boolean(c));
  }, [enabled, selectedUserIds, companionsByUserId]);

  const excludedCompanions = useMemo(() => {
    if (!enabled || excludedUserIds.length === 0) {
      return [];
    }
    return excludedUserIds
      .map((userId) => companionsByUserId.get(userId))
      .filter((c): c is SessionCompanion => Boolean(c));
  }, [enabled, excludedUserIds, companionsByUserId]);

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
      const currentMode = getCompanionMode(
        userId,
        selectedUserIds,
        excludedUserIds,
      );
      const nextMode = getNextCompanionFilterMode(currentMode);

      const nextSelected = selectedUserIds.filter((id) => id !== userId);
      const nextExcluded = excludedUserIds.filter((id) => id !== userId);

      if (nextMode === 'include') {
        nextSelected.push(userId);
      } else if (nextMode === 'exclude') {
        nextExcluded.push(userId);
      }

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete(TEAMMATE_QUERY_PARAM);
      for (const id of nextSelected) {
        nextParams.append(TEAMMATE_QUERY_PARAM, id);
      }
      nextParams.delete(EXCLUDE_TEAMMATE_QUERY_PARAM);
      for (const id of nextExcluded) {
        nextParams.append(EXCLUDE_TEAMMATE_QUERY_PARAM, id);
      }

      setSearchParams(nextParams, {
        replace: true,
        preventScrollReset: true,
      });
    },
    [searchParams, selectedUserIds, excludedUserIds, setSearchParams],
  );

  const clearFilters = useCallback(() => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete(TEAMMATE_QUERY_PARAM);
    nextParams.delete(EXCLUDE_TEAMMATE_QUERY_PARAM);
    setSearchParams(nextParams, {
      replace: true,
      preventScrollReset: true,
    });
  }, [searchParams, setSearchParams]);

  const teammateSearch = useMemo(() => {
    if (
      !enabled ||
      (selectedUserIds.length === 0 && excludedUserIds.length === 0)
    ) {
      return '';
    }
    const params = new URLSearchParams();
    for (const id of selectedUserIds) {
      params.append(TEAMMATE_QUERY_PARAM, id);
    }
    for (const id of excludedUserIds) {
      params.append(EXCLUDE_TEAMMATE_QUERY_PARAM, id);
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
