import type {
  CompTracking,
  FireteamActiveSession,
  FireteamMember,
  FireteamSessionMemberTarget,
  FireteamSessionOutcome,
  FireteamSessionResult,
} from '~/api';

export type DevFireteamMockScenario =
  | 'mixed'
  | 'unregistered'
  | 'race'
  | 'all-active'
  | 'all-inactive'
  | 'throttled';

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
      status?: number;
      retryAfterSeconds?: number;
    };

export const HTTP_SERVICE_UNAVAILABLE = 503;
export const FALLBACK_COOLDOWN_STEPS_SECONDS = [10, 20, 30] as const;

const MS_PER_SECOND = 1000;

export function parseRetryAfterHeader(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (Number.isNaN(parsedDateMs)) return undefined;
  const deltaSeconds = Math.ceil((parsedDateMs - nowMs) / MS_PER_SECOND);
  return deltaSeconds >= 1 ? deltaSeconds : undefined;
}

export function parseRetryAfterSeconds(
  error: unknown,
  response?: Pick<Response, 'headers'>,
  nowMs: number = Date.now(),
): number | undefined {
  const fromHeader = parseRetryAfterHeader(
    response?.headers.get('Retry-After'),
    nowMs,
  );
  if (fromHeader !== undefined) {
    return fromHeader;
  }

  if (
    error &&
    typeof error === 'object' &&
    'retryAfterSeconds' in error &&
    typeof error.retryAfterSeconds === 'number' &&
    Number.isFinite(error.retryAfterSeconds) &&
    error.retryAfterSeconds >= 1
  ) {
    return Math.ceil(error.retryAfterSeconds);
  }

  return undefined;
}

export function resolveFireteamCooldownSeconds(
  explicitRetryAfterSeconds: number | undefined,
  consecutive503Count: number,
): number {
  if (
    typeof explicitRetryAfterSeconds === 'number' &&
    Number.isFinite(explicitRetryAfterSeconds) &&
    explicitRetryAfterSeconds >= 1
  ) {
    return Math.ceil(explicitRetryAfterSeconds);
  }

  const stepIndex = Math.min(
    Math.max(consecutive503Count - 1, 0),
    FALLBACK_COOLDOWN_STEPS_SECONDS.length - 1,
  );
  return FALLBACK_COOLDOWN_STEPS_SECONDS[stepIndex];
}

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

export const UNREGISTERED_MEMBER_FALLBACK_NAME = 'Destiny Guardian';

export function isUnregisteredMember(
  member: Pick<FireteamMember, 'registered'>,
): boolean {
  return member.registered === false;
}

export function getFireteamMemberDisplayName(
  member: Pick<FireteamMember, 'displayName'>,
): string {
  const trimmed = member.displayName?.trim();
  return trimmed ? trimmed : UNREGISTERED_MEMBER_FALLBACK_NAME;
}

export function getMemberKey(
  member: Pick<FireteamMember, 'id' | 'membershipId'>,
): string {
  return member.id || member.membershipId;
}

export function resolveMemberDefaultCharacterId(
  member: FireteamMember,
  activeSessions?: MemberSessionData[],
): string | undefined {
  const characters = member.characters ?? [];
  const isKnownCharacter = (characterId: string) =>
    characters.length === 0 || characters.some((c) => c.id === characterId);

  const sessions =
    activeSessions ??
    (member.activeSessions ?? []).map((session) =>
      toMemberSessionData(getMemberKey(member), session),
    );
  const pendingSessions = sessions.filter(
    (session) => session.status === 'pending' && Boolean(session.characterId),
  );
  const activeSessionChar =
    pendingSessions.find((session) => isKnownCharacter(session.characterId))
      ?.characterId ?? pendingSessions[0]?.characterId;

  if (activeSessionChar) {
    return activeSessionChar;
  }

  if (
    member.currentCharacterId &&
    isKnownCharacter(member.currentCharacterId)
  ) {
    return member.currentCharacterId;
  }

  return undefined;
}

export interface FireteamMemberDefaultState {
  characterId?: string;
  key: string;
}

export function buildFireteamDefaultStateMap(
  members: FireteamMember[],
  bulkResults?: TrackedFireteamSessionResult[],
): Record<string, FireteamMemberDefaultState> {
  const bulkResultsByUserId = indexBulkResultsByUserId(bulkResults);
  const defaults: Record<string, FireteamMemberDefaultState> = {};

  for (const member of members) {
    if (isUnregisteredMember(member)) continue;
    const memberKey = getMemberKey(member);
    if (!memberKey) continue;
    const memberBulkResults = lookupMemberResults(member, bulkResultsByUserId);
    const activeSessions = getMemberActiveSessions(member, memberBulkResults);
    const hasPendingActive = activeSessions.some(
      (session) => session.status === 'pending',
    );
    const characterId = resolveMemberDefaultCharacterId(member, activeSessions);
    let key = 'auto';
    if (hasPendingActive && characterId) {
      key = `active:${characterId}`;
    } else if (characterId) {
      key = `current:${characterId}`;
    }
    defaults[memberKey] = { characterId, key };
  }

  return defaults;
}

export function buildFireteamDefaultCharacterMap(
  members: FireteamMember[],
  bulkResults?: TrackedFireteamSessionResult[],
): Record<string, string | undefined> {
  const states = buildFireteamDefaultStateMap(members, bulkResults);
  const defaults: Record<string, string | undefined> = {};
  for (const [memberKey, state] of Object.entries(states)) {
    defaults[memberKey] = state.characterId;
  }
  return defaults;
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

export function attachExpectedSessionIds(
  results: FireteamSessionResult[],
  targets: FireteamSessionMemberTarget[],
): TrackedFireteamSessionResult[] {
  if (results.length === 0 || targets.length === 0) {
    return results;
  }
  const expectedByPair = new Map<string, string>();
  for (const target of targets) {
    if (target.expectedSessionId && target.characterId) {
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
  isRegistered: boolean;
  defaultCharId?: string;
  effectiveCharId?: string;
  isAutoTarget: boolean;
  isPinned: boolean;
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
  unregisteredCount: number;
  readyCount: number;
  compUpgradeCount: number;
  selectedCompUpgradeCount: number;
  activeHeaderCount: number;
  activeSelectedCount: number;
}

export interface BuildFireteamViewModelInput {
  members: FireteamMember[];
  draftCharacters: Record<string, string | null>;
  excludedMemberIds: Record<string, boolean>;
  bulkResults?: TrackedFireteamSessionResult[];
  visibleResults?: FireteamSessionResult[];
  trackComp?: boolean;
}

export function buildFireteamViewModel({
  members,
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
  let unregisteredCount = 0;
  let compUpgradeCount = 0;
  let selectedCompUpgradeCount = 0;
  let readyCount = 0;
  let activeHeaderCount = 0;
  let activeSelectedCount = 0;

  for (const member of members) {
    const memberKey = getMemberKey(member);
    if (isUnregisteredMember(member)) {
      unregisteredCount += 1;
      memberViews.push({
        member,
        memberKey,
        isRegistered: false,
        isAutoTarget: false,
        isPinned: false,
        activeSessions: [],
        isSelectedCharActive: false,
        hasAnyActive: false,
        isReadyToStart: false,
        isSelectedForBulk: false,
        willEnableComp: false,
      });
      continue;
    }

    if (member.id) {
      memberNames[member.id] = member.displayName;
    }
    if (member.membershipId) {
      memberNames[member.membershipId] = member.displayName;
    }

    const memberBulkResults = lookupMemberResults(member, bulkResultsByUserId);
    const memberVisibleResults = lookupMemberResults(
      member,
      visibleResultsByUserId,
    );
    const activeSessions = getMemberActiveSessions(member, memberBulkResults);
    const defaultCharId = resolveMemberDefaultCharacterId(
      member,
      activeSessions,
    );
    const hasDraftOverride = Object.prototype.hasOwnProperty.call(
      draftCharacters,
      memberKey,
    );
    const draftOverride = hasDraftOverride
      ? draftCharacters[memberKey]
      : undefined;
    const effectiveCharId = hasDraftOverride
      ? (draftOverride ?? undefined)
      : defaultCharId;
    const isPinned =
      typeof draftOverride === 'string' && draftOverride !== defaultCharId;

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
    const isAutoTarget = !hasAnyActive && !effectiveCharId;
    const isReadyToStart =
      Boolean(memberKey) &&
      (!hasAnyActive ||
        (!trackComp && !isSelectedCharActive && Boolean(effectiveCharId)));
    const activeSession = selectedActiveSession ?? otherActiveSession;
    const canEnableComp = Boolean(
      activeSession &&
      !activeSession.trackComp &&
      !activeSession.compTracking?.enabled,
    );
    const willEnableComp = trackComp && canEnableComp;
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
    if (isSelectedForBulk && memberKey && !targetsByMember.has(memberKey)) {
      if (willEnableComp && activeSession?.characterId) {
        targetsByMember.set(memberKey, {
          userId: memberKey,
          characterId: activeSession.characterId,
          expectedSessionId: activeSession.id,
        });
        selectedCompUpgradeCount += 1;
      } else if (isReadyToStart) {
        targetsByMember.set(memberKey, {
          userId: memberKey,
          ...(effectiveCharId ? { characterId: effectiveCharId } : {}),
        });
      }
    }

    memberViews.push({
      member,
      memberKey,
      isRegistered: true,
      defaultCharId,
      effectiveCharId,
      isAutoTarget,
      isPinned,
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
    unregisteredCount,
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
