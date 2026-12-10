import type {
  CompanionInstance,
  Session,
  SessionCompanion,
  SessionCompanionLoadout,
  SessionMatch,
  SessionParticipant,
} from '~/api';
import { calculateRatio } from '~/calculations/precision';
import { setBungieUrl } from '~/lib/utils';

export interface MatchCompanionWeapon {
  itemHash: string;
  name: string;
  icon?: string;
  isEnhanced: boolean;
  hasActiveCatalyst: boolean;
}

export interface MatchCompanion {
  characterId: string;
  userId: string;
  displayName: string;
  characterClass?: string;
  emblemUrl?: string;
  sessionId?: string;
  kills: number;
  deaths: number;
  assists: number;
  kd: number;
  kda: number;
  hasPerformance: boolean;
  subclassName?: string;
  subclassIcon?: string;
  weapons: MatchCompanionWeapon[];
}

function compareCompanions(a: SessionCompanion, b: SessionCompanion): number {
  if (b.sharedMatches !== a.sharedMatches) {
    return b.sharedMatches - a.sharedMatches;
  }
  if (b.wins !== a.wins) {
    return b.wins - a.wins;
  }
  const nameDiff = a.displayName
    .toLowerCase()
    .localeCompare(b.displayName.toLowerCase());
  if (nameDiff !== 0) {
    return nameDiff;
  }
  return a.userId.localeCompare(b.userId);
}

function compareCompanionInstances(
  a: CompanionInstance,
  b: CompanionInstance,
): number {
  if (b.sharedMatches !== a.sharedMatches) {
    return b.sharedMatches - a.sharedMatches;
  }
  return a.sessionId.localeCompare(b.sessionId);
}

interface CompanionAccumulator {
  userId: string;
  displayName: string;
  sharedMatches: number;
  wins: number;
  losses: number;
  sessions: Map<string, CompanionInstance>;
}

export function getCompanionCharacterIds(
  companion: SessionCompanion,
  participants?: Record<string, SessionParticipant>,
): Set<string> {
  const ids = new Set<string>();
  for (const instance of companion.sessions ?? []) {
    if (instance.characterId) {
      ids.add(instance.characterId);
    }
  }
  if (participants) {
    for (const [charId, participant] of Object.entries(participants)) {
      if (participant.userId === companion.userId) {
        ids.add(participant.characterId || charId);
      }
    }
  }
  return ids;
}

export const TEAMMATE_QUERY_PARAM = 'teammate';
export const EXCLUDE_TEAMMATE_QUERY_PARAM = 'excludeTeammate';

export type CompanionFilterMode = 'off' | 'include' | 'exclude';

const NEXT_COMPANION_FILTER_MODE: Record<
  CompanionFilterMode,
  CompanionFilterMode
> = {
  off: 'include',
  include: 'exclude',
  exclude: 'off',
};

export function getNextCompanionFilterMode(
  mode: CompanionFilterMode,
): CompanionFilterMode {
  return NEXT_COMPANION_FILTER_MODE[mode];
}

export interface ParsedCompanionFilters {
  selectedUserIds: string[];
  excludedUserIds: string[];
  selectedCompanions: SessionCompanion[];
  excludedCompanions: SessionCompanion[];
}

function collectValidatedParamIds(
  searchParams: URLSearchParams,
  paramName: string,
  validUserIds: Set<string>,
  disallowedUserIds?: Set<string>,
): Set<string> {
  const ids = new Set<string>();

  for (const rawValue of searchParams.getAll(paramName)) {
    for (const rawId of rawValue.split(',')) {
      if (!rawId || !validUserIds.has(rawId) || disallowedUserIds?.has(rawId)) {
        continue;
      }
      ids.add(rawId);
    }
  }

  return ids;
}

export function parseCompanionFilters(
  searchParams: URLSearchParams,
  companions: SessionCompanion[],
): ParsedCompanionFilters {
  if (companions.length === 0) {
    return {
      selectedUserIds: [],
      excludedUserIds: [],
      selectedCompanions: [],
      excludedCompanions: [],
    };
  }

  const validUserIds = new Set(companions.map((c) => c.userId));
  const selectedSet = collectValidatedParamIds(
    searchParams,
    TEAMMATE_QUERY_PARAM,
    validUserIds,
  );
  const excludedSet = collectValidatedParamIds(
    searchParams,
    EXCLUDE_TEAMMATE_QUERY_PARAM,
    validUserIds,
    selectedSet,
  );

  const selectedCompanions: SessionCompanion[] = [];
  const excludedCompanions: SessionCompanion[] = [];
  const selectedUserIds: string[] = [];
  const excludedUserIds: string[] = [];

  for (const companion of companions) {
    if (selectedSet.has(companion.userId)) {
      selectedCompanions.push(companion);
      selectedUserIds.push(companion.userId);
    } else if (excludedSet.has(companion.userId)) {
      excludedCompanions.push(companion);
      excludedUserIds.push(companion.userId);
    }
  }

  return {
    selectedUserIds,
    excludedUserIds,
    selectedCompanions,
    excludedCompanions,
  };
}

export function formatSelectedCompanionNames(
  companions: SessionCompanion[],
): string {
  if (companions.length === 0) {
    return '';
  }
  if (companions.length === 1) {
    return companions[0].displayName;
  }
  if (companions.length === 2) {
    return `${companions[0].displayName} & ${companions[1].displayName}`;
  }
  const leading = companions
    .slice(0, -1)
    .map((c) => c.displayName)
    .join(', ');
  const last = companions[companions.length - 1].displayName;
  return `${leading} & ${last}`;
}

export function formatCompanionFilterPhrase(
  includedCompanions: SessionCompanion[],
  excludedCompanions: SessionCompanion[],
): string {
  const parts: string[] = [];
  if (includedCompanions.length > 0) {
    parts.push(`with ${formatSelectedCompanionNames(includedCompanions)}`);
  }
  if (excludedCompanions.length > 0) {
    parts.push(`without ${formatSelectedCompanionNames(excludedCompanions)}`);
  }
  return parts.join(', ');
}

export function getVerifiedMatchCompanions(
  match: SessionMatch,
  participants: Record<string, SessionParticipant> | undefined,
  loadouts: Record<string, SessionCompanionLoadout> | undefined,
): MatchCompanion[] {
  if (!participants || match.isPrivate) return [];

  return match.companions
    .flatMap((companion) => {
      const participant = participants[companion.characterId];
      if (!participant?.userId) return [];
      const loadout = companion.snapshotId
        ? loadouts?.[companion.snapshotId]
        : undefined;
      const { kills, deaths, assists } = companion;
      return [
        {
          ...companion,
          userId: participant.userId,
          displayName: participant.displayName || 'Guardian',
          characterClass: participant.class,
          emblemUrl: setBungieUrl(participant.emblemUrl),
          kd: calculateRatio(kills, deaths),
          kda: calculateRatio(kills + assists, deaths),
          subclassName: loadout?.subclass?.name,
          subclassIcon: setBungieUrl(loadout?.subclass?.icon),
          weapons: (loadout?.weapons ?? []).map((weapon) => ({
            ...weapon,
            itemHash: String(weapon.itemHash),
            icon: setBungieUrl(weapon.icon),
          })),
        },
      ];
    })
    .sort(
      (a, b) =>
        a.displayName
          .toLowerCase()
          .localeCompare(b.displayName.toLowerCase()) ||
        a.characterId.localeCompare(b.characterId),
    );
}

export function resolveDetailCompanions(
  session: Session | undefined,
  matches: SessionMatch[] | undefined,
  participants: Record<string, SessionParticipant> | undefined,
): SessionCompanion[] {
  if (session?.summary?.companions?.length) return session.summary.companions;
  const byUser = new Map<string, CompanionAccumulator>();

  for (const match of matches ?? []) {
    if (match.isPrivate) continue;
    const seenUsers = new Set<string>();
    const seenInstances = new Set<CompanionInstance>();
    for (const companion of match.companions) {
      const participant = participants?.[companion.characterId];
      if (!participant?.userId || participant.userId === session?.userId)
        continue;
      const { userId, displayName } = participant;
      let user = byUser.get(userId);
      if (!user) {
        user = {
          userId,
          displayName: displayName || 'Guardian',
          sharedMatches: 0,
          wins: 0,
          losses: 0,
          sessions: new Map(),
        };
        byUser.set(userId, user);
      }
      if (!seenUsers.has(userId)) {
        seenUsers.add(userId);
        user.sharedMatches++;
        if (match.hasPerformance) {
          if (match.won) user.wins++;
          else user.losses++;
        }
      }
      const sessionId = companion.sessionId ?? '';
      const key = sessionId || companion.characterId;
      let instance = user.sessions.get(key);
      if (!instance) {
        instance = {
          sessionId,
          characterId: companion.characterId,
          class: participant.class,
          emblemUrl: participant.emblemUrl,
          sharedMatches: 0,
        };
        user.sessions.set(key, instance);
      }
      if (!seenInstances.has(instance)) {
        seenInstances.add(instance);
        instance.sharedMatches++;
      }
    }
  }

  return Array.from(byUser.values(), ({ sessions, ...user }) => ({
    ...user,
    sessions: Array.from(sessions.values()).sort(compareCompanionInstances),
  })).sort(compareCompanions);
}

export function filterSessionMatches(
  matches: SessionMatch[],
  included: SessionCompanion[],
  excluded: SessionCompanion[],
  participants?: Record<string, SessionParticipant>,
): SessionMatch[] {
  if (!included.length && !excluded.length) return matches;
  const includedIds = included.map((companion) =>
    getCompanionCharacterIds(companion, participants),
  );
  const excludedIds = excluded.map((companion) =>
    getCompanionCharacterIds(companion, participants),
  );
  return matches.filter((match) => {
    const companions = match.isPrivate ? [] : match.companions;
    return (
      includedIds.every((ids) =>
        companions.some(({ characterId }) => ids.has(characterId)),
      ) &&
      excludedIds.every(
        (ids) => !companions.some(({ characterId }) => ids.has(characterId)),
      )
    );
  });
}

export function getCompanionSessionPath(
  userId: string,
  instance: Pick<CompanionInstance, 'characterId' | 'sessionId'>,
): string {
  if (instance.sessionId) {
    return `/profile/${userId}/c/${instance.characterId}/sessions/${instance.sessionId}`;
  }
  return `/profile/${userId}/c/${instance.characterId}`;
}

export function getCompanionPrimaryEmblem(
  companion: SessionCompanion,
): string | undefined {
  for (const instance of companion.sessions ?? []) {
    const resolved = setBungieUrl(instance.emblemUrl);
    if (resolved) {
      return resolved;
    }
  }
  return undefined;
}

export function formatSharedMatchCount(
  sharedMatches: number,
  totalMatches?: number,
): string {
  if (totalMatches !== undefined && totalMatches > sharedMatches) {
    return `${sharedMatches}/${totalMatches} ${totalMatches === 1 ? 'match' : 'matches'}`;
  }
  return `${sharedMatches} ${sharedMatches === 1 ? 'match' : 'matches'}`;
}
