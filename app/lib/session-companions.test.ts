import { describe, expect, it } from 'vitest';
import type { SessionCompanion } from '~/api';

import {
  formatCompanionFilterPhrase,
  formatSelectedCompanionNames,
  formatSharedMatchCount,
  getCompanionPrimaryEmblem,
  getCompanionSessionPath,
  getNextCompanionFilterMode,
  parseCompanionFilters,
} from './session-companions';

describe('session-companions domain helpers', () => {
  it('formats companion paths, emblems, and match counts', () => {
    expect(
      getCompanionSessionPath('user-tragic', {
        characterId: 'char-tragic',
        sessionId: 'sess-tragic',
      }),
    ).toBe('/profile/user-tragic/c/char-tragic/sessions/sess-tragic');

    expect(
      getCompanionSessionPath('user-tragic', {
        characterId: 'char-tragic',
        sessionId: '',
      }),
    ).toBe('/profile/user-tragic/c/char-tragic');

    expect(
      getCompanionPrimaryEmblem({
        userId: 'user-tragic',
        displayName: 'Tragic',
        sharedMatches: 2,
        wins: 2,
        losses: 0,
        sessions: [
          {
            sessionId: 'sess-1',
            characterId: 'char-1',
            emblemUrl: '/img/emblem.jpg',
            sharedMatches: 2,
          },
        ],
      }),
    ).toBe('https://www.bungie.net/img/emblem.jpg');

    expect(formatSharedMatchCount(1)).toBe('1 match');
    expect(formatSharedMatchCount(3)).toBe('3 matches');
    expect(formatSharedMatchCount(3, 6)).toBe('3/6 matches');
  });

  it('cycles tri-state companion filter mode Off -> Include -> Exclude -> Off', () => {
    expect(getNextCompanionFilterMode('off')).toBe('include');
    expect(getNextCompanionFilterMode('include')).toBe('exclude');
    expect(getNextCompanionFilterMode('exclude')).toBe('off');
  });

  it('parses companion filters in canonical order with validation, deduplication, and mutual exclusivity', () => {
    const tragic: SessionCompanion = {
      userId: 'user-tragic',
      displayName: 'Tragic',
      sharedMatches: 2,
      wins: 2,
      losses: 0,
      sessions: [],
    };
    const nova: SessionCompanion = {
      userId: 'user-nova',
      displayName: 'Nova',
      sharedMatches: 2,
      wins: 1,
      losses: 1,
      sessions: [],
    };
    const params = new URLSearchParams(
      'teammate=user-tragic&excludeTeammate=user-tragic&excludeTeammate=user-nova&excludeTeammate=user-nova&excludeTeammate=unknown',
    );

    expect(parseCompanionFilters(params, [tragic, nova])).toEqual({
      selectedUserIds: ['user-tragic'],
      excludedUserIds: ['user-nova'],
      selectedCompanions: [tragic],
      excludedCompanions: [nova],
    });

    const reversedExcludeParams = new URLSearchParams(
      'excludeTeammate=user-nova&excludeTeammate=user-tragic',
    );
    expect(
      parseCompanionFilters(reversedExcludeParams, [tragic, nova]),
    ).toEqual({
      selectedUserIds: [],
      excludedUserIds: ['user-tragic', 'user-nova'],
      selectedCompanions: [],
      excludedCompanions: [tragic, nova],
    });

    const csvParams = new URLSearchParams(
      'teammate=user-nova,user-tragic,unknown,&excludeTeammate=user-nova',
    );
    expect(parseCompanionFilters(csvParams, [tragic, nova])).toEqual({
      selectedUserIds: ['user-tragic', 'user-nova'],
      excludedUserIds: [],
      selectedCompanions: [tragic, nova],
      excludedCompanions: [],
    });

    const csvExcludeParams = new URLSearchParams(
      'excludeTeammate=user-nova,user-tragic,user-nova',
    );
    expect(parseCompanionFilters(csvExcludeParams, [tragic, nova])).toEqual({
      selectedUserIds: [],
      excludedUserIds: ['user-tragic', 'user-nova'],
      selectedCompanions: [],
      excludedCompanions: [tragic, nova],
    });
  });

  it('formats companion filter phrases for include-only, exclude-only, mixed, and empty states', () => {
    const tragic: SessionCompanion = {
      userId: 'user-tragic',
      displayName: 'Tragic',
      sharedMatches: 2,
      wins: 2,
      losses: 0,
      sessions: [],
    };
    const nova: SessionCompanion = {
      userId: 'user-nova',
      displayName: 'Nova',
      sharedMatches: 2,
      wins: 1,
      losses: 1,
      sessions: [],
    };

    expect(formatCompanionFilterPhrase([], [])).toBe('');
    expect(formatCompanionFilterPhrase([tragic], [])).toBe('with Tragic');
    expect(formatCompanionFilterPhrase([], [nova])).toBe('without Nova');
    expect(formatCompanionFilterPhrase([], [tragic, nova])).toBe(
      'without Tragic & Nova',
    );
    expect(formatCompanionFilterPhrase([tragic], [nova])).toBe(
      'with Tragic, without Nova',
    );
  });
});
