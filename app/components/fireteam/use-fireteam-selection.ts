import { useCallback, useMemo, useState } from 'react';
import type { FireteamMemberDefaultState } from '~/lib/fireteam-sessions';

export interface DraftCharacterEntry {
  characterId: string | null;
  baseDefaultKey: string;
}

export function updateDraftCharacters(
  prev: Record<string, DraftCharacterEntry>,
  memberKey: string,
  defaultState: FireteamMemberDefaultState | undefined,
  nextCharId?: string | null,
): Record<string, DraftCharacterEntry> {
  const defaultCharId = defaultState?.characterId;
  const baseDefaultKey = defaultState?.key ?? 'auto';
  const clearsToDefault =
    nextCharId === undefined ||
    (nextCharId === null && defaultCharId === undefined) ||
    (typeof nextCharId === 'string' && nextCharId === defaultCharId);

  if (clearsToDefault) {
    if (!(memberKey in prev)) return prev;
    const next = { ...prev };
    delete next[memberKey];
    return next;
  }

  return {
    ...prev,
    [memberKey]: {
      characterId: nextCharId,
      baseDefaultKey,
    },
  };
}

export function evictStaleDraftEntries(
  drafts: Record<string, DraftCharacterEntry>,
  defaultStates: Record<string, FireteamMemberDefaultState>,
): Record<string, DraftCharacterEntry> {
  let changed = false;
  const retained: Record<string, DraftCharacterEntry> = {};

  for (const [memberKey, entry] of Object.entries(drafts)) {
    const currentState = defaultStates[memberKey];
    const currentKey = currentState?.key ?? 'auto';
    const matchesDefaultChar =
      entry.characterId === null
        ? currentState?.characterId === undefined
        : entry.characterId === currentState?.characterId;

    if (currentKey === entry.baseDefaultKey && !matchesDefaultChar) {
      retained[memberKey] = entry;
    } else {
      changed = true;
    }
  }

  return changed ? retained : drafts;
}

export function pruneStaleDraftCharacters(
  drafts: Record<string, DraftCharacterEntry>,
  defaultStates: Record<string, FireteamMemberDefaultState>,
): Record<string, string | null> {
  const retained = evictStaleDraftEntries(drafts, defaultStates);
  const active: Record<string, string | null> = {};
  for (const [memberKey, entry] of Object.entries(retained)) {
    active[memberKey] = entry.characterId;
  }
  return active;
}

export interface UseFireteamSelectionResult {
  draftCharacters: Record<string, string | null>;
  excludedMemberIds: Record<string, boolean>;
  toggleMemberBulkSelect: (memberKey: string, selected: boolean) => void;
  selectMemberCharacter: (
    memberKey: string,
    nextCharId?: string | null,
  ) => void;
}

export function useFireteamSelection(
  defaultStates: Record<string, FireteamMemberDefaultState>,
): UseFireteamSelectionResult {
  const [draftEntries, setDraftEntries] = useState<
    Record<string, DraftCharacterEntry>
  >({});
  const [excludedMemberIds, setExcludedMemberIds] = useState<
    Record<string, boolean>
  >({});

  const retainedEntries = evictStaleDraftEntries(draftEntries, defaultStates);
  if (retainedEntries !== draftEntries) {
    setDraftEntries(retainedEntries);
  }

  const draftCharacters = useMemo(() => {
    const active: Record<string, string | null> = {};
    for (const [memberKey, entry] of Object.entries(retainedEntries)) {
      active[memberKey] = entry.characterId;
    }
    return active;
  }, [retainedEntries]);

  const toggleMemberBulkSelect = useCallback(
    (memberKey: string, selected: boolean) => {
      setExcludedMemberIds((prev) => ({
        ...prev,
        [memberKey]: !selected,
      }));
    },
    [],
  );

  const selectMemberCharacter = useCallback(
    (memberKey: string, nextCharId?: string | null) => {
      const defaultState = defaultStates[memberKey];
      setDraftEntries((prev) =>
        updateDraftCharacters(prev, memberKey, defaultState, nextCharId),
      );
    },
    [defaultStates],
  );

  return {
    draftCharacters,
    excludedMemberIds,
    toggleMemberBulkSelect,
    selectMemberCharacter,
  };
}
