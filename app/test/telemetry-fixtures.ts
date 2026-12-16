import type {
  CharacterBaseline,
  CharacterGoals,
  CharacterTelemetryResponse,
  PlayerGoal,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryTraitPerk,
  TelemetryWeaponSummary,
} from '~/api';

export function makeTelemetryMatch(
  overrides: Partial<TelemetryMatch> = {},
): TelemetryMatch {
  return {
    activityId: 'act-1',
    period: new Date('2026-11-24T20:00:00Z'),
    location: 'Javelin-4',
    activity: 'Trials of Osiris',
    estimatedGameMode: 'trials',
    kills: 10,
    deaths: 5,
    assists: 3,
    won: true,
    ...overrides,
  };
}

export function makeTelemetryWeaponSummary(
  overrides: Partial<TelemetryWeaponSummary> = {},
): TelemetryWeaponSummary {
  return {
    itemHash: 882778888n,
    name: 'Rose',
    icon: '/rose.png',
    bucketHash: 1498876634n,
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 5,
    ...overrides,
  };
}

export function makeTelemetryTraitPerk(
  overrides: Partial<TelemetryTraitPerk> = {},
): TelemetryTraitPerk {
  return {
    hash: 1015611457n,
    name: 'Kill Clip',
    icon: '/perks/kill-clip.png',
    ...overrides,
  };
}

export function makeTelemetrySnapshotSummary(
  overrides: Partial<TelemetrySnapshotSummary> = {},
): TelemetrySnapshotSummary {
  return {
    id: 'snap-1',
    name: 'Solar Hunter',
    isFocused: false,
    ...overrides,
  };
}

export function makeCharacterTelemetry(
  overrides: Partial<CharacterTelemetryResponse> = {},
): CharacterTelemetryResponse {
  return {
    matches: [],
    snapshots: {},
    weapons: {},
    totalCount: overrides.matches?.length ?? 0,
    truncated: false,
    ...overrides,
  };
}

export function makeCharacterBaseline(
  overrides: Partial<CharacterBaseline> = {},
): CharacterBaseline {
  return {
    windowStart: new Date('2026-10-01T00:00:00Z'),
    computedAt: new Date('2026-11-24T20:00:00Z'),
    refreshAvailableAt: new Date('2026-11-25T20:00:00Z'),
    overall: {
      matchesPlayed: 20,
      kd: 1.5,
      winRate: 0.6,
    },
    ...overrides,
  };
}

export function makePlayerGoal(
  overrides: Partial<PlayerGoal> = {},
): PlayerGoal {
  return {
    id: 'goal-1',
    type: 'rolling_kd',
    source: 'user',
    status: 'active',
    window: 20,
    target: 1.5,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    updatedAt: new Date('2026-11-24T20:00:00Z'),
    progress: {
      matchesPlayed: 10,
      decidedMatches: 10,
      value: 1.35,
    },
    ...overrides,
  };
}

export function makeCharacterGoals(
  overrides: Partial<CharacterGoals> = {},
): CharacterGoals {
  return {
    goals: [],
    suggestions: [],
    needsTrackedMatches: false,
    ...overrides,
  };
}
