import { data } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { FireteamMember, FireteamSessionResult } from '~/api';

import {
  type TrackedFireteamSessionResult,
  attachExpectedSessionIds,
  buildFireteamDefaultCharacterMap,
  buildFireteamDefaultStateMap,
  buildFireteamViewModel,
  findMemberBulkOutcome,
  formatBulkStartSummary,
  getFireteamMemberDisplayName,
  getMemberActiveSessions,
  isFailedFireteamActionResult,
  isUnregisteredMember,
  mergeTrackedFireteamSessionEntries,
  parseRetryAfterHeader,
  parseRetryAfterSeconds,
  reconcileTrackedFireteamSessionEntries,
  resolveFireteamCooldownSeconds,
  resolveMemberDefaultCharacterId,
} from './fireteam-sessions';

const baseMember: FireteamMember = {
  id: 'user-1',
  membershipId: 'mem-1',
  displayName: 'HunterGuardian',
  characters: [
    {
      id: 'char-hunter',
      class: 'Hunter',
      race: 'Awoken',
      light: BigInt(2020),
      emblemURL: '/emblem-h.png',
      emblemBackgroundURL: '/bg-h.png',
      currentTitle: 'Flawless',
      emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
    },
    {
      id: 'char-warlock',
      class: 'Warlock',
      race: 'Human',
      light: BigInt(2015),
      emblemURL: '/emblem-w.png',
      emblemBackgroundURL: '/bg-w.png',
      currentTitle: 'Glorious',
      emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
    },
  ],
};

describe('resolveMemberDefaultCharacterId', () => {
  it('prefers active session character when present', () => {
    const memberWithActive: FireteamMember = {
      ...baseMember,
      currentCharacterId: 'char-hunter',
      activeSessions: [
        {
          sessionId: 'sess-w',
          characterId: 'char-warlock',
          startedAt: new Date('2026-11-25T00:00:00Z'),
        },
      ],
    };

    expect(resolveMemberDefaultCharacterId(memberWithActive)).toBe(
      'char-warlock',
    );
  });

  it('uses currentCharacterId for inactive caller when present and valid', () => {
    const callerWithCurrent: FireteamMember = {
      ...baseMember,
      currentCharacterId: 'char-warlock',
    };

    expect(resolveMemberDefaultCharacterId(callerWithCurrent)).toBe(
      'char-warlock',
    );
  });

  it('returns undefined (Auto) for inactive teammates without currentCharacterId or when currentCharacterId is stale', () => {
    expect(resolveMemberDefaultCharacterId(baseMember)).toBeUndefined();
    expect(
      resolveMemberDefaultCharacterId({
        ...baseMember,
        currentCharacterId: 'char-deleted',
      }),
    ).toBeUndefined();
  });
});

describe('buildFireteamDefaultCharacterMap', () => {
  it('maps each member key to active session, currentCharacterId, or undefined for Auto', () => {
    const result = buildFireteamDefaultCharacterMap([
      { ...baseMember, currentCharacterId: 'char-warlock' },
      {
        id: 'user-2',
        membershipId: 'mem-2',
        displayName: 'AutoTeammate',
        characters: baseMember.characters,
      },
    ]);

    expect(result).toEqual({
      'user-1': 'char-warlock',
      'user-2': undefined,
    });
  });
});

describe('getMemberActiveSessions', () => {
  it('maps FireteamMember.activeSessions into pending MemberSessionData', () => {
    const startedAt = new Date('2026-11-25T00:00:00Z');
    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-active-1',
          characterId: 'char-hunter',
          startedAt,
          trackComp: true,
        },
      ],
    };

    const active = getMemberActiveSessions(member);
    expect(active).toEqual([
      {
        id: 'sess-active-1',
        userId: 'user-1',
        characterId: 'char-hunter',
        status: 'pending',
        startedAt,
        trackComp: true,
      },
    ]);
  });

  it('merges bulk start results for both started and skipped_active outcomes', () => {
    const bulkResults: FireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-warlock',
        outcome: 'started',
        session: {
          id: 'sess-new-2',
          userId: 'user-1',
          characterId: 'char-warlock',
          startedAt: new Date('2026-11-25T00:10:00.000Z'),
          status: 'pending',
          name: 'Comp Grind',
          aggregateIds: [],
          compTracking: { enabled: true },
        },
      },
    ];

    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-active-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-11-25T00:00:00Z'),
        },
      ],
    };

    const merged = getMemberActiveSessions(member, bulkResults);
    expect(merged).toHaveLength(2);
    expect(merged.find((s) => s.characterId === 'char-hunter')?.id).toBe(
      'sess-active-1',
    );
    expect(merged.find((s) => s.characterId === 'char-warlock')).toMatchObject({
      id: 'sess-new-2',
      name: 'Comp Grind',
      status: 'pending',
      trackComp: true,
    });
  });

  it('replaces existing active session entry when bulk result matches same characterId', () => {
    const bulkResults: FireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'skipped_active',
        session: {
          id: 'sess-active-1',
          userId: 'user-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-11-25T00:00:00.000Z'),
          status: 'pending',
          name: 'Existing Session',
          aggregateIds: ['g1', 'g2'],
        },
      },
    ];

    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-active-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-11-25T00:00:00Z'),
        },
      ],
    };

    const merged = getMemberActiveSessions(member, bulkResults);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 'sess-active-1',
      name: 'Existing Session',
      aggregateIds: ['g1', 'g2'],
    });
  });

  it('keeps client-started sessions active when upgraded to Competitive tracking before loader activeSessions refreshes', () => {
    const bulkResults: FireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'comp_tracking_enabled',
        session: {
          id: 'sess-just-started',
          userId: 'user-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:00:00.000Z'),
          status: 'pending',
          name: 'Already Running Session',
          aggregateIds: [],
          compTracking: { enabled: true },
        },
      },
    ];

    const merged = getMemberActiveSessions(baseMember, bulkResults);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 'sess-just-started',
      characterId: 'char-hunter',
      status: 'pending',
      trackComp: true,
      compTracking: { enabled: true },
    });
  });

  it('ignores an upgrade result whose session id no longer matches a newer active session on the same character', () => {
    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-newer',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:05:00.000Z'),
          trackComp: false,
        },
      ],
    };
    const bulkResults: FireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'comp_tracking_enabled',
        session: {
          id: 'sess-older',
          userId: 'user-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:00:00.000Z'),
          status: 'pending',
          aggregateIds: [],
          compTracking: { enabled: true },
        },
      },
    ];

    const merged = getMemberActiveSessions(member, bulkResults);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 'sess-newer',
      trackComp: false,
    });
  });

  it('removes an active session for a character when bulkResults reports stale_session for that session', () => {
    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-ended',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:00:00.000Z'),
        },
      ],
    };
    const bulkResults: TrackedFireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'stale_session',
        expectedSessionId: 'sess-ended',
      },
    ];

    expect(getMemberActiveSessions(member, bulkResults)).toEqual([]);
  });

  it('preserves a newer replacement session when stale_session invalidates an older expectedSessionId', () => {
    const member: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-replacement',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:05:00.000Z'),
          trackComp: false,
        },
      ],
    };
    const bulkResults: TrackedFireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'stale_session',
        expectedSessionId: 'sess-ended',
      },
    ];

    const merged = getMemberActiveSessions(member, bulkResults);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 'sess-replacement',
      characterId: 'char-hunter',
    });
  });
});

describe('findMemberBulkOutcome', () => {
  const bulkResults: FireteamSessionResult[] = [
    {
      userId: 'user-1',
      characterId: 'char-warlock',
      outcome: 'started',
      session: {
        id: 'sess-2',
        userId: 'user-1',
        characterId: 'char-warlock',
        startedAt: new Date('2026-11-25T00:10:00.000Z'),
        aggregateIds: [],
      },
    },
  ];

  it('returns outcome matching member and characterId', () => {
    expect(findMemberBulkOutcome(baseMember, 'char-warlock', bulkResults)).toBe(
      'started',
    );
  });

  it('returns undefined when characterId is provided and does not match any bulk result', () => {
    expect(
      findMemberBulkOutcome(baseMember, 'char-hunter', bulkResults),
    ).toBeUndefined();
  });

  it('falls back to first matching outcome only when characterId is omitted', () => {
    expect(findMemberBulkOutcome(baseMember, undefined, bulkResults)).toBe(
      'started',
    );
  });
});

describe('buildFireteamViewModel', () => {
  it('computes views, names, targets, and active/ready counts in a single pass', () => {
    const activeMember: FireteamMember = {
      ...baseMember,
      activeSessions: [
        {
          sessionId: 'sess-w',
          characterId: 'char-warlock',
          startedAt: new Date('2026-11-25T00:00:00Z'),
        },
      ],
    };

    const inactiveMember: FireteamMember = {
      id: 'user-2',
      membershipId: 'mem-2',
      displayName: 'ReadyTitan',
      characters: [
        {
          id: 'char-titan',
          class: 'Titan',
          race: 'Exo',
          light: BigInt(2020),
          emblemURL: '/emblem-t.png',
          emblemBackgroundURL: '/bg-t.png',
          currentTitle: 'Iron Lord',
          emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
        },
      ],
    };

    const viewModel = buildFireteamViewModel({
      members: [activeMember, inactiveMember],
      draftCharacters: {
        'user-1': 'char-hunter',
      },
      excludedMemberIds: {},
    });

    expect(viewModel.memberNames).toEqual({
      'user-1': 'HunterGuardian',
      'mem-1': 'HunterGuardian',
      'user-2': 'ReadyTitan',
      'mem-2': 'ReadyTitan',
    });
    expect(viewModel.readyCount).toBe(2);
    expect(viewModel.activeHeaderCount).toBe(1);
    expect(viewModel.activeSelectedCount).toBe(0);
    expect(viewModel.selectedTargets).toEqual([
      { userId: 'user-1', characterId: 'char-hunter' },
      { userId: 'user-2' },
    ]);

    expect(viewModel.memberViews[0].selectedActiveSession).toBeUndefined();
    expect(viewModel.memberViews[0].otherActiveSession?.id).toBe('sess-w');
    expect(viewModel.memberViews[0].otherActiveCharacterClass).toBe('Warlock');
    expect(viewModel.memberViews[1].isAutoTarget).toBe(true);
    expect(viewModel.memberViews[1].effectiveCharId).toBeUndefined();
  });

  it('reconciles Auto targets with resolved characterIds from bulkResults immediately', () => {
    const secondMember: FireteamMember = {
      id: 'user-2',
      membershipId: 'mem-2',
      displayName: 'ReadyTitan',
      characters: [
        {
          id: 'char-titan',
          class: 'Titan',
          race: 'Exo',
          light: BigInt(2020),
          emblemURL: '/emblem-t.png',
          emblemBackgroundURL: '/bg-t.png',
          currentTitle: 'Iron Lord',
          emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
        },
      ],
    };

    const bulkResults: FireteamSessionResult[] = [
      {
        userId: 'user-1',
        characterId: 'char-hunter',
        outcome: 'started',
        session: {
          id: 'sess-h',
          userId: 'user-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-11-25T00:10:00Z'),
          status: 'pending',
          aggregateIds: [],
        },
      },
      {
        userId: 'mem-2',
        characterId: 'char-titan',
        outcome: 'skipped_active',
        session: {
          id: 'sess-t',
          userId: 'mem-2',
          characterId: 'char-titan',
          startedAt: new Date('2026-11-25T00:05:00Z'),
          status: 'pending',
          aggregateIds: [],
        },
      },
    ];

    const viewModel = buildFireteamViewModel({
      members: [baseMember, secondMember],
      draftCharacters: {},
      excludedMemberIds: {},
      bulkResults,
      visibleResults: bulkResults,
    });

    expect(viewModel.memberViews[0].effectiveCharId).toBe('char-hunter');
    expect(viewModel.memberViews[0].selectedActiveSession?.id).toBe('sess-h');
    expect(viewModel.memberViews[0].bulkOutcome).toBe('started');
    expect(viewModel.memberViews[1].effectiveCharId).toBe('char-titan');
    expect(viewModel.memberViews[1].selectedActiveSession?.id).toBe('sess-t');
    expect(viewModel.memberViews[1].bulkOutcome).toBe('skipped_active');
    expect(viewModel.activeHeaderCount).toBe(2);
    expect(viewModel.readyCount).toBe(0);
  });
});

describe('formatBulkStartSummary', () => {
  const makeResult = (
    userId: string,
    outcome: 'started' | 'skipped_active',
  ): FireteamSessionResult => ({
    userId,
    characterId: `char-${userId}`,
    outcome,
    session: {
      id: `sess-${userId}`,
      userId,
      characterId: `char-${userId}`,
      startedAt: new Date('2026-11-25T00:10:00.000Z'),
      aggregateIds: [],
    },
  });

  it('formats mixed started and skipped_active results', () => {
    expect(
      formatBulkStartSummary([
        makeResult('u1', 'skipped_active'),
        makeResult('u2', 'started'),
        makeResult('u3', 'started'),
      ]),
    ).toEqual({
      title: 'Started 2 sessions; skipped 1 already active.',
      startedCount: 2,
      skippedCount: 1,
    });
  });

  it('formats single and multiple started results', () => {
    expect(formatBulkStartSummary([makeResult('u1', 'started')]).title).toBe(
      'Started 1 fireteam session.',
    );
    expect(
      formatBulkStartSummary([
        makeResult('u1', 'started'),
        makeResult('u2', 'started'),
      ]).title,
    ).toBe('Started 2 fireteam sessions.');
  });

  it('formats all skipped_active results', () => {
    expect(
      formatBulkStartSummary([makeResult('u1', 'skipped_active')]).title,
    ).toBe('1 teammate already has an active session.');
    expect(
      formatBulkStartSummary([
        makeResult('u1', 'skipped_active'),
        makeResult('u2', 'skipped_active'),
      ]).title,
    ).toBe('2 teammates already have active sessions.');
  });
});

describe('parseRetryAfterHeader & parseRetryAfterSeconds & resolveFireteamCooldownSeconds', () => {
  it('parses integer seconds and HTTP-date Retry-After headers', () => {
    const nowMs = Date.parse('2026-12-18T00:00:00.000Z');
    expect(parseRetryAfterHeader('15', nowMs)).toBe(15);
    expect(
      parseRetryAfterHeader('Fri, 18 Dec 2026 00:00:25 GMT', nowMs),
    ).toBe(25);
    expect(parseRetryAfterHeader('0', nowMs)).toBeUndefined();
    expect(parseRetryAfterHeader('invalid', nowMs)).toBeUndefined();
  });

  it('prefers Retry-After header and falls back to error.retryAfterSeconds', () => {
    expect(
      parseRetryAfterSeconds(
        { retryAfterSeconds: 10 },
        new Response(null, { status: 503, headers: { 'Retry-After': '18' } }),
      ),
    ).toBe(18);
    expect(
      parseRetryAfterSeconds(
        { retryAfterSeconds: 12 },
        new Response(null, { status: 503 }),
      ),
    ).toBe(12);
    expect(
      parseRetryAfterSeconds({}, new Response(null, { status: 503 })),
    ).toBeUndefined();
  });

  it('uses explicit retryAfterSeconds when present and steps 10 -> 20 -> 30 on consecutive fallbacks', () => {
    expect(resolveFireteamCooldownSeconds(14, 1)).toBe(14);
    expect(resolveFireteamCooldownSeconds(undefined, 1)).toBe(10);
    expect(resolveFireteamCooldownSeconds(undefined, 2)).toBe(20);
    expect(resolveFireteamCooldownSeconds(undefined, 3)).toBe(30);
    expect(resolveFireteamCooldownSeconds(undefined, 5)).toBe(30);
  });
});

describe('isFailedFireteamActionResult', () => {
  it('returns true for error payloads, ok: false results, HTTP 4xx/5xx status, and DataWithResponseInit errors', () => {
    expect(
      isFailedFireteamActionResult({
        error: { message: 'target user is not in your current fireteam' },
      }),
    ).toBe(true);
    expect(
      isFailedFireteamActionResult({ ok: false, error: 'Failed to start' }),
    ).toBe(true);
    expect(
      isFailedFireteamActionResult(
        data({ error: 'Forbidden' }, { status: 403 }),
      ),
    ).toBe(true);
    expect(isFailedFireteamActionResult(undefined, 503)).toBe(true);
  });

  it('returns false for successful actions and redirect undefined payloads', () => {
    expect(isFailedFireteamActionResult(undefined)).toBe(false);
    expect(isFailedFireteamActionResult({ ok: true, results: [] })).toBe(false);
    expect(isFailedFireteamActionResult({ enabled: true }, 200)).toBe(false);
  });
});

describe('attachExpectedSessionIds & reconcileTrackedFireteamSessionEntries', () => {
  it('attaches submitted expectedSessionId onto matching results and reconciles against subsequent loader refreshes', () => {
    const initialMembers: FireteamMember[] = [baseMember];
    const startedResult: FireteamSessionResult = {
      userId: 'user-1',
      characterId: 'char-hunter',
      outcome: 'started',
      session: {
        id: 'sess-a',
        userId: 'user-1',
        characterId: 'char-hunter',
        startedAt: new Date('2026-12-14T00:00:00Z'),
        status: 'pending',
        aggregateIds: [],
      },
    };

    const entries = mergeTrackedFireteamSessionEntries(
      undefined,
      [startedResult],
      initialMembers,
    );

    expect(
      reconcileTrackedFireteamSessionEntries(entries, initialMembers),
    ).toBe(entries);

    const confirmedMembers: FireteamMember[] = [
      {
        ...baseMember,
        activeSessions: [
          {
            sessionId: 'sess-a',
            characterId: 'char-hunter',
            startedAt: new Date('2026-12-14T00:00:00Z'),
          },
        ],
      },
    ];
    expect(
      reconcileTrackedFireteamSessionEntries(entries, confirmedMembers),
    ).toBe(entries);

    const replacedMembers: FireteamMember[] = [
      {
        ...baseMember,
        activeSessions: [
          {
            sessionId: 'sess-b',
            characterId: 'char-hunter',
            startedAt: new Date('2026-12-14T00:10:00Z'),
          },
        ],
      },
    ];
    expect(
      reconcileTrackedFireteamSessionEntries(entries, replacedMembers),
    ).toBeUndefined();

    const endedMembers: FireteamMember[] = [
      {
        ...baseMember,
        activeSessions: [],
      },
    ];
    expect(
      reconcileTrackedFireteamSessionEntries(entries, endedMembers),
    ).toBeUndefined();

    const staleResults = attachExpectedSessionIds(
      [
        {
          userId: 'user-1',
          characterId: 'char-hunter',
          outcome: 'stale_session',
        },
      ],
      [
        {
          userId: 'user-1',
          characterId: 'char-hunter',
          expectedSessionId: 'sess-a',
        },
      ],
    );
    expect(staleResults[0].expectedSessionId).toBe('sess-a');

    const staleEntries = mergeTrackedFireteamSessionEntries(
      undefined,
      staleResults,
      confirmedMembers,
    );
    expect(
      reconcileTrackedFireteamSessionEntries(staleEntries, confirmedMembers),
    ).toBe(staleEntries);
    expect(
      reconcileTrackedFireteamSessionEntries(staleEntries, replacedMembers),
    ).toBeUndefined();
  });

  it('excludes unregistered members from targets, counts, and default state maps while preserving order', () => {
    const registeredActive: FireteamMember = {
      ...baseMember,
      id: 'user-active',
      membershipId: 'mem-active',
      displayName: 'ActiveHunter',
      registered: true,
      activeSessions: [
        {
          sessionId: 'sess-active-1',
          characterId: 'char-hunter',
          startedAt: new Date('2026-12-14T00:00:00Z'),
          trackComp: false,
        },
      ],
    };
    const registeredReady: FireteamMember = {
      ...baseMember,
      id: 'user-ready',
      membershipId: 'mem-ready',
      displayName: 'ReadyTitan',
      registered: true,
      currentCharacterId: 'char-hunter',
    };
    const unregistered: FireteamMember = {
      id: '',
      membershipId: 'mem-unreg',
      displayName: 'NewFriend#4821',
      characters: [],
      registered: false,
    };

    const members = [registeredActive, unregistered, registeredReady];
    const defaultStates = buildFireteamDefaultStateMap(members);
    expect(Object.keys(defaultStates)).toEqual(['user-active', 'user-ready']);

    const viewModel = buildFireteamViewModel({
      members,
      draftCharacters: { 'mem-unreg': 'char-fake' },
      excludedMemberIds: {},
      trackComp: true,
    });

    expect(viewModel.memberViews.map((v) => v.memberKey)).toEqual([
      'user-active',
      'mem-unreg',
      'user-ready',
    ]);
    expect(viewModel.memberViews[0].isRegistered).toBe(true);
    expect(viewModel.memberViews[1].isRegistered).toBe(false);
    expect(viewModel.memberViews[1].isReadyToStart).toBe(false);
    expect(viewModel.memberViews[1].isSelectedForBulk).toBe(false);
    expect(viewModel.memberViews[1].hasAnyActive).toBe(false);
    expect(viewModel.memberViews[1].willEnableComp).toBe(false);
    expect(viewModel.unregisteredCount).toBe(1);
    expect(viewModel.readyCount).toBe(1);
    expect(viewModel.activeHeaderCount).toBe(1);
    expect(viewModel.activeSelectedCount).toBe(1);
    expect(viewModel.compUpgradeCount).toBe(1);
    expect(viewModel.selectedTargets.map((t) => t.userId)).toEqual([
      'user-active',
      'user-ready',
    ]);
    expect(viewModel.memberNames).not.toHaveProperty('mem-unreg');
    expect(isUnregisteredMember(unregistered)).toBe(true);
    expect(isUnregisteredMember(registeredReady)).toBe(false);
    expect(getFireteamMemberDisplayName(unregistered)).toBe('NewFriend#4821');
    expect(
      getFireteamMemberDisplayName({ ...unregistered, displayName: '   ' }),
    ).toBe('Destiny Guardian');
  });
});
