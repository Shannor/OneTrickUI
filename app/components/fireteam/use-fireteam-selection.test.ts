import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FireteamMemberDefaultState } from '~/lib/fireteam-sessions';

import {
  evictStaleDraftEntries,
  pruneStaleDraftCharacters,
  updateDraftCharacters,
  useFireteamSelection,
} from './use-fireteam-selection';

const currentState = (characterId: string): FireteamMemberDefaultState => ({
  characterId,
  key: `current:${characterId}`,
});

const activeState = (characterId: string): FireteamMemberDefaultState => ({
  characterId,
  key: `active:${characterId}`,
});

const autoState: FireteamMemberDefaultState = {
  characterId: undefined,
  key: 'auto',
};

describe('updateDraftCharacters', () => {
  it('stores draft with baseDefaultKey when selecting a different character, pinning from Auto, or overriding caller to Auto', () => {
    expect(
      updateDraftCharacters({}, 'u1', currentState('c1'), 'c2'),
    ).toEqual({
      u1: { characterId: 'c2', baseDefaultKey: 'current:c1' },
    });
    expect(updateDraftCharacters({}, 'u2', autoState, 'c3')).toEqual({
      u2: { characterId: 'c3', baseDefaultKey: 'auto' },
    });
    expect(
      updateDraftCharacters({}, 'u1', currentState('c1'), null),
    ).toEqual({
      u1: { characterId: null, baseDefaultKey: 'current:c1' },
    });
  });

  it('removes draft when selecting the default character or clearing override', () => {
    const initial = { u1: { characterId: 'c2', baseDefaultKey: 'current:c1' } };

    expect(
      updateDraftCharacters(initial, 'u1', currentState('c1'), 'c1'),
    ).toEqual({});
    expect(
      updateDraftCharacters(initial, 'u1', currentState('c1'), undefined),
    ).toEqual({});
    expect(
      updateDraftCharacters(
        { u2: { characterId: 'c3', baseDefaultKey: 'auto' } },
        'u2',
        autoState,
        null,
      ),
    ).toEqual({});
  });

  it('returns the same reference when clearing a member without an existing draft', () => {
    const initial = {};
    expect(
      updateDraftCharacters(initial, 'u1', currentState('c1'), 'c1'),
    ).toBe(initial);
  });
});

describe('evictStaleDraftEntries & pruneStaleDraftCharacters', () => {
  it('keeps drafts whose baseDefaultKey matches the current default state (including Auto)', () => {
    const drafts = {
      u1: { characterId: 'c2', baseDefaultKey: 'current:c1' },
      u2: { characterId: 'c4', baseDefaultKey: 'auto' },
    };

    expect(
      pruneStaleDraftCharacters(drafts, {
        u1: currentState('c1'),
        u2: autoState,
      }),
    ).toEqual({
      u1: 'c2',
      u2: 'c4',
    });
  });

  it('drops drafts when default state transitions to active or updates character', () => {
    const drafts = {
      u1: { characterId: null, baseDefaultKey: 'current:c1' },
      u2: { characterId: 'c4', baseDefaultKey: 'auto' },
    };

    expect(
      evictStaleDraftEntries(drafts, {
        u1: activeState('c1'),
        u2: activeState('c4'),
      }),
    ).toEqual({});
    expect(
      pruneStaleDraftCharacters(drafts, {
        u1: currentState('c9'),
        u2: autoState,
      }),
    ).toEqual({
      u2: 'c4',
    });
  });
});

describe('useFireteamSelection', () => {
  it('tracks ephemeral pins from Auto, supports caller Auto override, and resets cleanly', () => {
    const { result } = renderHook(
      ({ defaults }) => useFireteamSelection(defaults),
      {
        initialProps: {
          defaults: {
            u1: currentState('c1'),
            u2: autoState,
          } as Record<string, FireteamMemberDefaultState>,
        },
      },
    );

    act(() => {
      result.current.selectMemberCharacter('u2', 'c3');
      result.current.selectMemberCharacter('u1', null);
    });
    expect(result.current.draftCharacters).toEqual({ u1: null, u2: 'c3' });

    act(() => {
      result.current.selectMemberCharacter('u2', null);
      result.current.selectMemberCharacter('u1', undefined);
    });
    expect(result.current.draftCharacters).toEqual({});
  });

  it('permanently evicts invalidated pins so an old pin does not resurrect after an active session ends, while keeping pins across failed starts', () => {
    const { result, rerender } = renderHook(
      ({ defaults }) => useFireteamSelection(defaults),
      {
        initialProps: {
          defaults: { u2: autoState } as Record<
            string,
            FireteamMemberDefaultState
          >,
        },
      },
    );

    // Pin Auto teammate to c4
    act(() => {
      result.current.selectMemberCharacter('u2', 'c4');
    });
    expect(result.current.draftCharacters).toEqual({ u2: 'c4' });

    // Failed start re-renders with same default key -> pin preserved for retry
    rerender({ defaults: { u2: { ...autoState } } });
    expect(result.current.draftCharacters).toEqual({ u2: 'c4' });

    // Session starts on c4 -> pin evicted from stored state
    rerender({ defaults: { u2: activeState('c4') } });
    expect(result.current.draftCharacters).toEqual({});

    // Session later ends and revalidates back to Auto -> old c4 pin must NOT return
    rerender({ defaults: { u2: autoState } });
    expect(result.current.draftCharacters).toEqual({});
  });

  it('evicts a caller Auto override when a session starts on the same character as initial currentCharacterId', () => {
    const { result, rerender } = renderHook(
      ({ defaults }) => useFireteamSelection(defaults),
      {
        initialProps: {
          defaults: { u1: currentState('c1') } as Record<
            string,
            FireteamMemberDefaultState
          >,
        },
      },
    );

    act(() => {
      result.current.selectMemberCharacter('u1', null);
    });
    expect(result.current.draftCharacters).toEqual({ u1: null });

    rerender({ defaults: { u1: activeState('c1') } });
    expect(result.current.draftCharacters).toEqual({});
  });

  it('toggles excluded members for bulk start', () => {
    const { result } = renderHook(() =>
      useFireteamSelection({ u1: currentState('c1') }),
    );

    act(() => {
      result.current.toggleMemberBulkSelect('u1', false);
    });
    expect(result.current.excludedMemberIds).toEqual({ u1: true });

    act(() => {
      result.current.toggleMemberBulkSelect('u1', true);
    });
    expect(result.current.excludedMemberIds).toEqual({ u1: false });
  });
});
