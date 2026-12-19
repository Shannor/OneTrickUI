import type {
  ActivityHistory,
  LoadoutSessionStats,
  Session,
  SessionDetailResponse,
  SessionLoadout,
  SessionLoadoutWeapon,
  SessionMatch,
  SessionMatchCompanion,
} from '~/api';

export function makeLoadoutSessionStats(
  overrides: Partial<LoadoutSessionStats> = {},
): LoadoutSessionStats {
  return {
    matchesPlayed: 4,
    wins: 3,
    losses: 1,
    kills: 48,
    deaths: 32,
    assists: 16,
    kdRatio: 1.5,
    winRate: 0.75,
    ...overrides,
  };
}

export function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    startedAt: new Date('2026-11-24T19:00:00Z'),
    userId: 'user-1',
    characterId: 'char-1',
    status: 'pending',
    aggregateIds: [],
    ...overrides,
  };
}

export function makeSessionMatch(
  overrides: Partial<SessionMatch> = {},
): SessionMatch {
  return {
    id: 'agg-1',
    activityId: 'inst-1',
    period: new Date('2026-11-24T20:00:00Z'),
    activity: 'Trials of Osiris',
    location: 'Javelin-4',
    imageUrl: '/map.png',
    activityIcon: '/trials.png',
    isPrivate: false,
    hasPerformance: true,
    kills: 12,
    weaponKills: {},
    precisionKills: {},
    deaths: 6,
    assists: 4,
    won: true,
    companions: [],
    ...overrides,
  };
}

export function makeSessionCompanion(
  characterId: string,
  overrides: Partial<SessionMatchCompanion> = {},
): SessionMatchCompanion {
  return {
    characterId,
    hasPerformance: true,
    kills: 0,
    deaths: 0,
    assists: 0,
    ...overrides,
  };
}

export function makeSessionLoadoutWeapon(
  overrides: Partial<SessionLoadoutWeapon> = {},
): SessionLoadoutWeapon {
  return {
    bucketHash: 1498876634n,
    itemHash: 882778888n,
    instanceId: 'inst-1',
    name: 'Rose',
    icon: '/rose.png',
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 5,
    tierTypeName: 'Legendary',
    isEnhanced: false,
    catalystState: 'none',
    sockets: [],
    ...overrides,
  };
}

export function makeSessionLoadout(
  overrides: Partial<SessionLoadout> = {},
): SessionLoadout {
  return {
    id: 'snap-1',
    name: 'Solar Hunter',
    characterId: 'char-1',
    weapons: [],
    stats: [],
    ...overrides,
  };
}

export function makeSessionDetail(
  overrides: Partial<SessionDetailResponse> = {},
): SessionDetailResponse {
  return {
    session: makeSession(),
    matches: [],
    loadouts: {},
    companionLoadouts: {},
    participants: {},
    weaponMetadata: {},
    ...overrides,
  };
}

export function makeActivityHistory(
  overrides: Partial<ActivityHistory> = {},
): ActivityHistory {
  return {
    location: 'Javelin-4',
    activity: 'Trials of Osiris',
    description: 'Elimination',
    period: new Date('2026-11-24T20:00:00Z'),
    referenceId: 1001n,
    activityHash: 2002n,
    activityIcon: '/trials.png',
    instanceId: 'inst-1',
    imageUrl: '/map.png',
    ...overrides,
  };
}
