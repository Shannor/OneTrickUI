import { useCallback, useMemo, useState } from 'react';

export interface DraftCharacterEntry {
  characterId: string;
  baseDefaultCharId?: string;
}

export function updateDraftCharacters(
  prev: Record<string, DraftCharacterEntry>,
  memberKey: string,
  defaultCharId: string | undefined,
  nextCharId?: string | null,
): Record<string, DraftCharacterEntry> {
  if (!nextCharId || nextCharId === defaultCharId) {
    if (!(memberKey in prev)) return prev;
    const next = { ...prev };
    delete next[memberKey];
    return next;
  }

  return {
    ...prev,
    [memberKey]: {
      characterId: nextCharId,
      baseDefaultCharId: defaultCharId,
    },
  };
}

export function pruneStaleDraftCharacters(
  drafts: Record<string, DraftCharacterEntry>,
  defaultCharacters: Record<string, string | undefined>,
): Record<string, string> {
  const active: Record<string, string> = {};
  for (const [memberKey, entry] of Object.entries(drafts)) {
    const currentDefault = defaultCharacters[memberKey];
    if (
      currentDefault === entry.baseDefaultCharId &&
      entry.characterId !== currentDefault
    ) {
      active[memberKey] = entry.characterId;
    }
  }
  return active;
}

export interface UseFireteamSelectionResult {
  draftCharacters: Record<string, string>;
  excludedMemberIds: Record<string, boolean>;
  toggleMemberBulkSelect: (memberKey: string, selected: boolean) => void;
  selectMemberCharacter: (
    memberKey: string,
    nextCharId?: string | null,
  ) => void;
}

export function useFireteamSelection(
  defaultCharacters: Record<string, string | undefined>,
): UseFireteamSelectionResult {
  const [draftEntries, setDraftEntries] = useState<
    Record<string, DraftCharacterEntry>
  >({});
  const [excludedMemberIds, setExcludedMemberIds] = useState<
    Record<string, boolean>
  >({});

  const draftCharacters = useMemo(
    () => pruneStaleDraftCharacters(draftEntries, defaultCharacters),
    [draftEntries, defaultCharacters],
  );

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
      const defaultCharId = defaultCharacters[memberKey];
      setDraftEntries((prev) =>
        updateDraftCharacters(prev, memberKey, defaultCharId, nextCharId),
      );
    },
    [defaultCharacters],
  );

  return {
    draftCharacters,
    excludedMemberIds,
    toggleMemberBulkSelect,
    selectMemberCharacter,
  };
}
