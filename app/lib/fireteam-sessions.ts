import type {
  CompTracking,
  FireteamActiveSession,
  FireteamMember,
  FireteamSessionMemberTarget,
  FireteamSessionOutcome,
  FireteamSessionResult,
} from '~/api';

export type DevFireteamMockScenario =
  'mixed' | 'race' | 'all-active' | 'all-inactive';

export interface MemberSessionData {
  id: string;
  name?: string;
  status?: 'pending' | 'complete';
  aggregateIds?: string[];
  userId: string;
  characterId: string;
  startedAt?: Date | string;
  trackComp?: boolean;
  compTracking?: CompTracking;
}

export type StartFireteamSessionsActionData =
  | {
      ok: true;
      results: FireteamSessionResult[];
    }
  | {
      ok: false;
      error: string;
    };

export const MAX_FIRETEAM_PREFERENCE_ENTRIES = 24;

const NOT_IN_FIRETEAM_RAW_ERROR = 'target user is not in your current fireteam';
const NOT_IN_FIRETEAM_USER_MESSAGE =
  'Teammate was not detected in your current Destiny 2 fireteam. If they are swapping Guardians or loading in, wait a moment and try again.';

function formatStartSessionMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (trimmed.toLowerCase() === NOT_IN_FIRETEAM_RAW_ERROR) {
    return NOT_IN_FIRETEAM_USER_MESSAGE;
  }
  return trimmed;
}

export function getStartSessionErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim().length > 0) {
    return formatStartSessionMessage(error);
  }
  if (error && typeof error === 'object') {
    if (
      'message' in error &&
      typeof error.message === 'string' &&
      error.message.trim().length > 0
    ) {
      return formatStartSessionMessage(error.message);
    }
    if (
      'error' in error &&
      typeof error.error === 'string' &&
      error.error.trim().length > 0
    ) {
      return formatStartSessionMessage(error.error);
    }
  }
  return 'Failed to start session. Please try again.';
}

export interface TrackedFireteamSessionResult extends FireteamSessionResult {
  expectedSessionId?: string;
}

export interface TrackedFireteamSessionEntry {
  result: TrackedFireteamSessionResult;
  baseMembers: FireteamMember[];
}

export function getMemberKey(
  member: Pick<FireteamMember, 'id' | 'membershipId'>,
): string {
  return member.id || member.membershipId;
}

export function resolveMemberDefaultCharacterId(
  member: FireteamMember,
  selectedCharacters?: Record<string, string>,
): string | undefined {
  const prefChar =
    (member.id ? selectedCharacters?.[member.id] : undefined) ??
    (member.membershipId
      ? selectedCharacters?.[member.membershipId]
      : undefined);

  const characters = member.characters ?? [];
  if (
    prefChar &&
    (characters.length === 0 || characters.some((c) => c.id === prefChar))
  ) {
    return prefChar;
  }

  const activeSessionChar = member.activeSessions?.find(
    (s) =>
      Boolean(s.characterId) &&
      (characters.length === 0 ||
        characters.some((c) => c.id === s.characterId)),
  )?.characterId;

  return activeSessionChar ?? characters[0]?.id;
}

export function buildFireteamCharacterMap(
  members: FireteamMember[],
  selectedCharacters?: Record<string, string>,
): Record<string, string> {
  const withCharacters: Record<string, string> = {};

  for (const member of members) {
    const memberKey = getMemberKey(member);
    const charId = resolveMemberDefaultCharacterId(member, selectedCharacters);
    if (!charId || !memberKey) continue;

    if (member.id) {
      withCharacters[member.id] = charId;
    }
    if (member.membershipId) {
      withCharacters[member.membershipId] = charId;
    }
  }

  return withCharacters;
}

export function mergeFireteamCharacterPreferences(
  existing: Record<string, string> | undefined,
  updates: Record<string, string>,
  maxEntries: number = MAX_FIRETEAM_PREFERENCE_ENTRIES,
): Record<string, string> {
  if (maxEntries <= 0) {
    return {};
  }

  const updateEntries = Object.entries(updates).filter(([key, value]) =>
    Boolean(key && value),
  );
  const updateKeys = new Set(updateEntries.map(([key]) => key));
  const retainedExisting = Object.entries(existing ?? {}).filter(
    ([key, value]) => Boolean(key && value) && !updateKeys.has(key),
  );

  const combined = [...retainedExisting, ...updateEntries];
  const bounded =
    combined.length > maxEntries ? combined.slice(-maxEntries) : combined;

  return Object.fromEntries(bounded);
}

export function isFireteamRedirectPath(redirectTo?: string | null): boolean {
  if (!redirectTo) return false;
  const pathname = redirectTo.split(/[?#]/, 1)[0] ?? '';
  return pathname === '/fireteam' || pathname.endsWith('/fireteam');
}

function unwrapActionPayload(actionResult: unknown): unknown {
  if (
    actionResult &&
    typeof actionResult === 'object' &&
    'data' in actionResult &&
    'init' in actionResult
  ) {
    return (actionResult as { data: unknown }).data;
  }
  return actionResult;
}

export function isFailedFireteamActionResult(
  actionResult: unknown,
  actionStatus?: number,
): boolean {
  if (typeof actionStatus === 'number' && actionStatus >= 400) {
    return true;
  }
  const payload = unwrapActionPayload(actionResult);
  if (!payload || typeof payload !== 'object') {
    return false;
  }
  if ('error' in payload && Boolean((payload as { error?: unknown }).error)) {
    return true;
  }
  if ('ok' in payload && (payload as { ok?: unknown }).ok === false) {
    return true;
  }
  return false;
}

export function mergeFireteamSessionResults(
  previous: TrackedFireteamSessionResult[] | undefined,
  incoming: TrackedFireteamSessionResult[],
): TrackedFireteamSessionResult[] {
  if (!previous || previous.length === 0) {
    return incoming;
  }
  if (incoming.length === 0) {
    return previous;
  }
  const byPair = new Map<string, TrackedFireteamSessionResult>();
  for (const item of previous) {
    byPair.set(`${item.userId}:${item.characterId}`, item);
  }
  for (const item of incoming) {
    byPair.set(`${item.userId}:${item.characterId}`, item);
  }
  return Array.from(byPair.values());
}

export function attachExpectedSessionIds(
  results: FireteamSessionResult[],
  targets: FireteamSessionMemberTarget[],
): TrackedFireteamSessionResult[] {
  if (results.length === 0 || targets.length === 0) {
    return results;
  }
  const expectedByPair = new Map<string, string>();
  for (const target of targets) {
    if (target.expectedSessionId) {
      expectedByPair.set(
        `${target.userId}:${target.characterId}`,
        target.expectedSessionId,
      );
    }
  }
  if (expectedByPair.size === 0) {
    return results;
  }
  return results.map((result) => {
    const expectedSessionId = expectedByPair.get(
      `${result.userId}:${result.characterId}`,
    );
    return expectedSessionId ? { ...result, expectedSessionId } : result;
  });
}

export function mergeTrackedFireteamSessionEntries(
  previous: TrackedFireteamSessionEntry[] | undefined,
  incoming: TrackedFireteamSessionResult[],
  baseMembers: FireteamMember[],
): TrackedFireteamSessionEntry[] {
  if (incoming.length === 0) {
    return previous ?? [];
  }
  const byPair = new Map<string, TrackedFireteamSessionEntry>();
  for (const entry of previous ?? []) {
    byPair.set(`${entry.result.userId}:${entry.result.characterId}`, entry);
  }
  for (const result of incoming) {
    byPair.set(`${result.userId}:${result.characterId}`, {
      result,
      baseMembers,
    });
  }
  return Array.from(byPair.values());
}

function findMatchingFireteamMember(
  members: FireteamMember[],
  userId: string,
): FireteamMember | undefined {
  return members.find(
    (member) =>
      (member.id && member.id === userId) ||
      (member.membershipId && member.membershipId === userId),
  );
}

export function reconcileTrackedFireteamSessionEntries(
  entries: TrackedFireteamSessionEntry[] | undefined,
  members: FireteamMember[],
): TrackedFireteamSessionEntry[] | undefined {
  if (!entries || entries.length === 0) {
    return entries;
  }

  const next = entries.filter((entry) => {
    if (entry.baseMembers === members) {
      return true;
    }

    const member = findMatchingFireteamMember(members, entry.result.userId);
    if (!member) {
      return true;
    }

    const liveSession = member.activeSessions?.find(
      (session) =>
        Boolean(session.sessionId) &&
        session.characterId === entry.result.characterId,
    );

    if (entry.result.outcome === 'stale_session') {
      return Boolean(
        liveSession &&
        (!entry.result.expectedSessionId ||
          liveSession.sessionId === entry.result.expectedSessionId),
      );
    }

    const trackedSessionId = entry.result.session?.id;
    if (!trackedSessionId) {
      return false;
    }

    return liveSession?.sessionId === trackedSessionId;
  });

  if (next.length === 0) {
    return undefined;
  }
  return next.length === entries.length ? entries : next;
}

export function toMemberSessionData(
  userId: string,
  activeSession: FireteamActiveSession,
): MemberSessionData {
  return {
    id: activeSession.sessionId,
    userId,
    characterId: activeSession.characterId,
    status: 'pending',
    startedAt: activeSession.startedAt,
    trackComp: activeSession.trackComp,
  };
}

export function toBulkResultSessionData(
  result: FireteamSessionResult,
): MemberSessionData | undefined {
  const { session } = result;
  if (!session) return undefined;
  return {
    id: session.id,
    userId: session.userId || result.userId,
    characterId: session.characterId || result.characterId,
    name: session.name,
    status: session.status ?? 'pending',
    aggregateIds: session.aggregateIds,
    startedAt: session.startedAt,
    trackComp: session.compTracking?.enabled,
    compTracking: session.compTracking,
  };
}

export function getMemberActiveSessions(
  member: FireteamMember,
  bulkResults?: TrackedFireteamSessionResult[],
): MemberSessionData[] {
  const userId = getMemberKey(member);
  const byCharacter = new Map<string, MemberSessionData>();

  for (const active of member.activeSessions ?? []) {
    if (!active.sessionId || !active.characterId) continue;
    byCharacter.set(active.characterId, toMemberSessionData(userId, active));
  }

  for (const result of bulkResults ?? []) {
    const matchesMember =
      (member.id && result.userId === member.id) ||
      (member.membershipId && result.userId === member.membershipId);
    if (!matchesMember) continue;

    if (result.outcome === 'stale_session') {
      const active = byCharacter.get(result.characterId);
      if (
        active &&
        (!result.expectedSessionId || active.id === result.expectedSessionId)
      ) {
        byCharacter.delete(result.characterId);
      }
      continue;
    }

    const mapped = toBulkResultSessionData(result);
    if (mapped?.characterId) {
      const active = byCharacter.get(mapped.characterId);
      const isUpgrade =
        result.outcome === 'comp_tracking_enabled' ||
        result.outcome === 'comp_tracking_already_enabled';
      if (isUpgrade && active && active.id !== mapped.id) continue;

      byCharacter.set(mapped.characterId, {
        ...mapped,
        trackComp:
          mapped.trackComp || (active?.id === mapped.id && active?.trackComp),
      });
    }
  }

  return Array.from(byCharacter.values());
}

export function findMemberBulkOutcome(
  member: FireteamMember,
  characterId: string | undefined,
  bulkResults?: FireteamSessionResult[],
): FireteamSessionOutcome | undefined {
  if (!bulkResults || bulkResults.length === 0) return undefined;

  const matching = bulkResults.filter(
    (r) =>
      (member.id && r.userId === member.id) ||
      (member.membershipId && r.userId === member.membershipId),
  );
  if (matching.length === 0) return undefined;

  const result = characterId
    ? matching.find((r) => r.characterId === characterId)
    : matching[0];
  return result?.outcome === 'stale_session' ? undefined : result?.outcome;
}

function indexBulkResultsByUserId(
  results?: TrackedFireteamSessionResult[],
): Map<string, TrackedFireteamSessionResult[]> | undefined {
  if (!results || results.length === 0) return undefined;

  const byUserId = new Map<string, TrackedFireteamSessionResult[]>();
  for (const result of results) {
    const existing = byUserId.get(result.userId);
    if (existing) {
      existing.push(result);
    } else {
      byUserId.set(result.userId, [result]);
    }
  }
  return byUserId;
}

function lookupMemberResults(
  member: Pick<FireteamMember, 'id' | 'membershipId'>,
  resultsByUserId?: Map<string, TrackedFireteamSessionResult[]>,
): TrackedFireteamSessionResult[] | undefined {
  if (!resultsByUserId) return undefined;

  const byId = member.id ? resultsByUserId.get(member.id) : undefined;
  const byMembershipId =
    member.membershipId && member.membershipId !== member.id
      ? resultsByUserId.get(member.membershipId)
      : undefined;

  if (byId && byMembershipId) {
    return [...byId, ...byMembershipId];
  }
  return byId ?? byMembershipId;
}

export interface FireteamMemberView {
  member: FireteamMember;
  memberKey: string;
  savedCharId?: string;
  effectiveCharId?: string;
  activeSessions: MemberSessionData[];
  selectedActiveSession?: MemberSessionData;
  otherActiveSession?: MemberSessionData;
  otherActiveCharacterClass?: string;
  isSelectedCharActive: boolean;
  hasAnyActive: boolean;
  isReadyToStart: boolean;
  isSelectedForBulk: boolean;
  bulkOutcome?: FireteamSessionOutcome;
  willEnableComp?: boolean;
}

export interface FireteamViewModel {
  memberViews: FireteamMemberView[];
  memberNames: Record<string, string>;
  selectedTargets: FireteamSessionMemberTarget[];
  readyCount: number;
  compUpgradeCount: number;
  selectedCompUpgradeCount: number;
  activeHeaderCount: number;
  activeSelectedCount: number;
}

export interface BuildFireteamViewModelInput {
  members: FireteamMember[];
  fireteamMemWithCharacters: Record<string, string>;
  draftCharacters: Record<string, string>;
  excludedMemberIds: Record<string, boolean>;
  bulkResults?: TrackedFireteamSessionResult[];
  visibleResults?: FireteamSessionResult[];
  trackComp?: boolean;
}

export function buildFireteamViewModel({
  members,
  fireteamMemWithCharacters,
  draftCharacters,
  excludedMemberIds,
  bulkResults,
  visibleResults,
  trackComp = false,
}: BuildFireteamViewModelInput): FireteamViewModel {
  const bulkResultsByUserId = indexBulkResultsByUserId(bulkResults);
  const visibleResultsByUserId =
    visibleResults === bulkResults
      ? bulkResultsByUserId
      : indexBulkResultsByUserId(visibleResults);

  const memberViews: FireteamMemberView[] = [];
  const memberNames: Record<string, string> = {};
  const targetsByMember = new Map<string, FireteamSessionMemberTarget>();
  let compUpgradeCount = 0;
  let selectedCompUpgradeCount = 0;
  let readyCount = 0;
  let activeHeaderCount = 0;
  let activeSelectedCount = 0;

  for (const member of members) {
    const memberKey = getMemberKey(member);
    if (member.id) {
      memberNames[member.id] = member.displayName;
    }
    if (member.membershipId) {
      memberNames[member.membershipId] = member.displayName;
    }

    const savedCharId =
      (member.id ? fireteamMemWithCharacters[member.id] : undefined) ??
      (member.membershipId
        ? fireteamMemWithCharacters[member.membershipId]
        : undefined);
    const effectiveCharId = draftCharacters[memberKey] ?? savedCharId;
    const memberBulkResults = lookupMemberResults(member, bulkResultsByUserId);
    const memberVisibleResults = lookupMemberResults(
      member,
      visibleResultsByUserId,
    );
    const activeSessions = getMemberActiveSessions(member, memberBulkResults);

    const selectedActiveSession = effectiveCharId
      ? activeSessions.find(
          (s) => s.characterId === effectiveCharId && s.status === 'pending',
        )
      : undefined;
    const otherActiveSession = selectedActiveSession
      ? undefined
      : activeSessions.find((s) => s.status === 'pending');
    const otherActiveCharacterClass = otherActiveSession
      ? member.characters?.find((c) => c.id === otherActiveSession.characterId)
          ?.class
      : undefined;

    const isSelectedCharActive = Boolean(selectedActiveSession);
    const hasAnyActive = isSelectedCharActive || Boolean(otherActiveSession);
    const isReadyToStart =
      !(trackComp ? hasAnyActive : isSelectedCharActive) &&
      Boolean(effectiveCharId);
    const activeSession = selectedActiveSession ?? otherActiveSession;
    const canEnableComp = Boolean(
      activeSession &&
      !activeSession.trackComp &&
      !activeSession.compTracking?.enabled,
    );
    const willEnableComp = trackComp && canEnableComp;
    const targetCharId = willEnableComp
      ? activeSession?.characterId
      : effectiveCharId;
    const isSelectedForBulk =
      (isReadyToStart || willEnableComp) && !excludedMemberIds[memberKey];
    const bulkOutcome = findMemberBulkOutcome(
      member,
      effectiveCharId,
      memberVisibleResults,
    );

    if (canEnableComp) {
      compUpgradeCount += 1;
    }

    if (isReadyToStart) {
      readyCount += 1;
    }
    if (hasAnyActive) {
      activeHeaderCount += 1;
    }
    if (isSelectedCharActive) {
      activeSelectedCount += 1;
    }
    if (
      isSelectedForBulk &&
      targetCharId &&
      memberKey &&
      !targetsByMember.has(memberKey)
    ) {
      targetsByMember.set(memberKey, {
        userId: memberKey,
        characterId: targetCharId,
        ...(willEnableComp && activeSession
          ? { expectedSessionId: activeSession.id }
          : {}),
      });
      if (willEnableComp) selectedCompUpgradeCount += 1;
    }

    memberViews.push({
      member,
      memberKey,
      savedCharId,
      effectiveCharId,
      activeSessions,
      selectedActiveSession,
      otherActiveSession,
      otherActiveCharacterClass,
      isSelectedCharActive,
      hasAnyActive,
      isReadyToStart,
      isSelectedForBulk,
      bulkOutcome,
      willEnableComp,
    });
  }

  return {
    memberViews,
    memberNames,
    selectedTargets: Array.from(targetsByMember.values()),
    compUpgradeCount,
    selectedCompUpgradeCount,
    readyCount,
    activeHeaderCount,
    activeSelectedCount,
  };
}

export interface BulkStartSummary {
  title: string;
  startedCount: number;
  skippedCount: number;
}

export function formatBulkStartSummary(
  results: FireteamSessionResult[],
): BulkStartSummary {
  let startedCount = 0;
  let skippedCount = 0;
  let upgradedCount = 0;
  let alreadyEnabledCount = 0;
  let staleCount = 0;

  for (const result of results) {
    if (result.outcome === 'started') {
      startedCount += 1;
    } else if (result.outcome === 'comp_tracking_enabled') {
      upgradedCount += 1;
    } else if (result.outcome === 'comp_tracking_already_enabled') {
      alreadyEnabledCount += 1;
    } else if (result.outcome === 'stale_session') {
      staleCount += 1;
    } else if (result.outcome === 'skipped_active') {
      skippedCount += 1;
    }
  }

  if (upgradedCount || alreadyEnabledCount || staleCount) {
    const parts = [];
    if (startedCount > 0) {
      parts.push(
        `Started ${startedCount} ${startedCount === 1 ? 'session' : 'sessions'}`,
      );
    }
    if (upgradedCount > 0) {
      const enabled = parts.length ? 'enabled' : 'Enabled';
      parts.push(
        `${enabled} Competitive tracking on ${upgradedCount} active ${upgradedCount === 1 ? 'session' : 'sessions'}`,
      );
    }
    if (alreadyEnabledCount > 0) {
      parts.push(`${alreadyEnabledCount} already tracking Competitive`);
    }
    if (staleCount > 0) {
      parts.push(
        `${staleCount} ${staleCount === 1 ? 'session is' : 'sessions are'} no longer active`,
      );
    }
    if (skippedCount > 0) parts.push(`skipped ${skippedCount} already active`);
    return { title: `${parts.join(', ')}.`, startedCount, skippedCount };
  }

  if (startedCount > 0 && skippedCount > 0) {
    const startedLabel = startedCount === 1 ? 'session' : 'sessions';
    return {
      title: `Started ${startedCount} ${startedLabel}; skipped ${skippedCount} already active.`,
      startedCount,
      skippedCount,
    };
  }

  if (startedCount > 0) {
    const startedLabel =
      startedCount === 1 ? 'fireteam session' : 'fireteam sessions';
    return {
      title: `Started ${startedCount} ${startedLabel}.`,
      startedCount,
      skippedCount,
    };
  }

  if (skippedCount > 0) {
    return {
      title:
        skippedCount === 1
          ? '1 teammate already has an active session.'
          : `${skippedCount} teammates already have active sessions.`,
      startedCount,
      skippedCount,
    };
  }

  return {
    title: 'No sessions were started.',
    startedCount,
    skippedCount,
  };
}
