import { describe, expect, it } from 'vitest';

import {
  buildDevMockBulkStartResults,
  getDevMockFireteamMembers,
  handleDevMockBulkStart,
  parseDevFireteamMockScenario,
} from './dev-fireteam-mock';

describe('dev-fireteam-mock', () => {
  it('parses valid scenario names and aliases', () => {
    expect(parseDevFireteamMockScenario('1')).toBe('mixed');
    expect(parseDevFireteamMockScenario('mixed')).toBe('mixed');
    expect(parseDevFireteamMockScenario('unregistered')).toBe('unregistered');
    expect(parseDevFireteamMockScenario('race')).toBe('race');
    expect(parseDevFireteamMockScenario('all-active')).toBe('all-active');
    expect(parseDevFireteamMockScenario('all-inactive')).toBe('all-inactive');
    expect(parseDevFireteamMockScenario('throttled')).toBe('throttled');
    expect(parseDevFireteamMockScenario('invalid')).toBeUndefined();
    expect(parseDevFireteamMockScenario(null)).toBeUndefined();
  });

  it('builds mixed scenario with 1 active member and 2 inactive members', () => {
    const members = getDevMockFireteamMembers('mixed');
    expect(members).toHaveLength(3);
    expect(members[0].activeSessions).toHaveLength(1);
    expect(members[0].activeSessions?.[0].startedAt).toBeInstanceOf(Date);
    expect(members[1].activeSessions).toBeUndefined();
    expect(members[2].activeSessions).toBeUndefined();
  });

  it('builds unregistered scenario with 1 active registered, 1 ready registered, and 1 unregistered member', () => {
    const members = getDevMockFireteamMembers('unregistered');
    expect(members).toHaveLength(3);
    expect(members[0].registered).toBe(true);
    expect(members[0].activeSessions).toHaveLength(1);
    expect(members[1].registered).toBe(true);
    expect(members[1].activeSessions).toBeUndefined();
    expect(members[2]).toMatchObject({
      id: '',
      displayName: 'NewFriend#4821',
      characters: [],
      registered: false,
    });
  });

  it('upgrades an existing mock session and starts a new session in the same request', () => {
    const [active, ready] = getDevMockFireteamMembers('mixed');
    const [upgrade, started] = buildDevMockBulkStartResults(
      'mixed',
      [
        {
          userId: active.id,
          characterId: active.characters[0].id,
          expectedSessionId: active.activeSessions?.[0].sessionId,
        },
        { userId: ready.id, characterId: ready.characters[0].id },
      ],
      true,
    );

    expect(upgrade.outcome).toBe('comp_tracking_enabled');
    expect(upgrade.session?.id).toBe(active.activeSessions?.[0].sessionId);
    expect(upgrade.session?.compTracking?.enabled).toBe(true);
    expect(started.outcome).toBe('started');
  });

  it('upgrades sessions started earlier in mock flow when Track Competitive Score is enabled afterwards', () => {
    const [active, readyOne, readyTwo] = getDevMockFireteamMembers('mixed');
    const startedWithoutComp = buildDevMockBulkStartResults(
      'mixed',
      [
        { userId: readyOne.id, characterId: readyOne.characters[0].id },
        { userId: readyTwo.id, characterId: readyTwo.characters[0].id },
      ],
      false,
    );

    expect(startedWithoutComp.map((r) => r.outcome)).toEqual([
      'started',
      'started',
    ]);
    expect(startedWithoutComp[0].session?.compTracking).toBeUndefined();

    const upgraded = buildDevMockBulkStartResults(
      'mixed',
      [
        {
          userId: active.id,
          characterId: active.characters[0].id,
          expectedSessionId: active.activeSessions?.[0].sessionId,
        },
        {
          userId: readyOne.id,
          characterId: readyOne.characters[0].id,
          expectedSessionId: startedWithoutComp[0].session?.id,
        },
        {
          userId: readyTwo.id,
          characterId: readyTwo.characters[0].id,
          expectedSessionId: startedWithoutComp[1].session?.id,
        },
      ],
      true,
    );

    expect(upgraded.map((r) => r.outcome)).toEqual([
      'comp_tracking_enabled',
      'comp_tracking_enabled',
      'comp_tracking_enabled',
    ]);
    expect(upgraded.every((r) => r.session?.compTracking?.enabled)).toBe(true);
    expect(upgraded[1].session?.id).toBe(startedWithoutComp[0].session?.id);
    expect(upgraded[2].session?.id).toBe(startedWithoutComp[1].session?.id);

    const [stale] = buildDevMockBulkStartResults(
      'mixed',
      [
        {
          userId: readyOne.id,
          characterId: readyOne.characters[0].id,
          expectedSessionId: 'non-existent-session',
        },
      ],
      true,
    );
    expect(stale.outcome).toBe('stale_session');
    expect(stale.session).toBeUndefined();
  });

  it('assigns a distinct upgradable session id when starting a second character on an already-active mock member', () => {
    const [active] = getDevMockFireteamMembers('mixed');
    const primarySessionId = active.activeSessions?.[0].sessionId;
    const altCharacterId = active.characters[1].id;

    const [startedAlt] = buildDevMockBulkStartResults(
      'mixed',
      [{ userId: active.id, characterId: altCharacterId }],
      false,
    );

    expect(startedAlt.outcome).toBe('started');
    expect(startedAlt.session?.id).not.toBe(primarySessionId);

    const [upgradedAlt] = buildDevMockBulkStartResults(
      'mixed',
      [
        {
          userId: active.id,
          characterId: altCharacterId,
          expectedSessionId: startedAlt.session?.id,
        },
      ],
      true,
    );

    expect(upgradedAlt.outcome).toBe('comp_tracking_enabled');
    expect(upgradedAlt.session?.id).toBe(startedAlt.session?.id);
    expect(upgradedAlt.session?.compTracking?.enabled).toBe(true);
  });

  it('simulates mixed skipped_active and started outcomes in race scenario', () => {
    const results = buildDevMockBulkStartResults(
      'race',
      [
        { userId: 'PKmxjnMbBeDkGyzp2ICa', characterId: '2305843009319907556' },
        { userId: 'zUk4BWzsezGpYAs0TIzY', characterId: '2305843009277090551' },
      ],
      true,
    );

    expect(results).toHaveLength(2);
    expect(results[0].outcome).toBe('skipped_active');
    expect(results[0].session?.name).toBe('Already Running Session');
    expect(results[0].session?.startedAt).toBeInstanceOf(Date);
    expect(results[1].outcome).toBe('started');
    expect(results[1].session?.name).toBe('Comp Fireteam Grind');
    expect(results[1].session?.compTracking?.enabled).toBe(true);
  });

  it('handles bulk start mock formData only when a valid mockScenario is present, including auto targets and throttled 503', () => {
    const members = [{ userId: 'PKmxjnMbBeDkGyzp2ICa' }];
    const emptyForm = new FormData();
    expect(handleDevMockBulkStart(emptyForm, members, false)).toBeUndefined();

    const mockForm = new FormData();
    mockForm.append('mockScenario', 'mixed');
    const result = handleDevMockBulkStart(mockForm, members, false);
    expect(result?.ok).toBe(true);
    if (result?.ok) {
      expect(result.results).toHaveLength(1);
      expect(result.results[0].characterId).toBe('2305843009319907556');
      expect(result.results[0].session?.name).toBe('Crucible Fireteam Session');
    }

    const throttledForm = new FormData();
    throttledForm.append('mockScenario', 'throttled');
    const throttled = handleDevMockBulkStart(throttledForm, members, false);
    expect(throttled).toMatchObject({
      ok: false,
      status: 503,
      retryAfterSeconds: 5,
    });
  });
});
