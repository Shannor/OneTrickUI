import type { SessionMatch, SessionMatchCompanion } from '~/api';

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
