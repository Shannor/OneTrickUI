import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  pruneStaleDraftCharacters,
  updateDraftCharacters,
  useFireteamSelection,
} from './use-fireteam-selection';

describe('updateDraftCharacters', () => {
  it('stores draft with baseDefaultCharId when selecting a different character or pinning from Auto', () => {
    expect(updateDraftCharacters({}, 'u1', 'c1', 'c2')).toEqual({
      u1: { characterId: 'c2', baseDefaultCharId: 'c1' },
    });
    expect(updateDraftCharacters({}, 'u2', undefined, 'c3')).toEqual({
      u2: { characterId: 'c3', baseDefaultCharId: undefined },
    });
  });

  it('removes draft when selecting the default character or resetting back to Auto', () => {
    const initial = { u1: { characterId: 'c2', baseDefaultCharId: 'c1' } };

    expect(updateDraftCharacters(initial, 'u1', 'c1', 'c1')).toEqual({});
    expect(updateDraftCharacters(initial, 'u1', 'c1', null)).toEqual({});
    expect(updateDraftCharacters(initial, 'u1', 'c1', undefined)).toEqual({});
  });

  it('returns the same reference when clearing a member without an existing draft', () => {
    const initial = {};
    expect(updateDraftCharacters(initial, 'u1', 'c1', 'c1')).toBe(initial);
  });
});

describe('pruneStaleDraftCharacters', () => {
  it('keeps drafts whose baseDefaultCharId matches the current default character (including undefined Auto)', () => {
    const drafts = {
      u1: { characterId: 'c2', baseDefaultCharId: 'c1' },
      u2: { characterId: 'c4', baseDefaultCharId: undefined },
    };

    expect(
      pruneStaleDraftCharacters(drafts, { u1: 'c1', u2: undefined }),
    ).toEqual({
      u1: 'c2',
      u2: 'c4',
    });
  });

  it('drops drafts when loader revalidation or resolved start updates the default character', () => {
    const drafts = {
      u1: { characterId: 'c2', baseDefaultCharId: 'c1' },
      u2: { characterId: 'c4', baseDefaultCharId: undefined },
    };

    expect(
      pruneStaleDraftCharacters(drafts, { u1: 'c2', u2: 'c4' }),
    ).toEqual({});
    expect(
      pruneStaleDraftCharacters(drafts, { u1: 'c9', u2: undefined }),
    ).toEqual({
      u2: 'c4',
    });
  });
});

describe('useFireteamSelection', () => {
  it('tracks ephemeral pins from Auto and resets back to Auto cleanly', () => {
    const { result } = renderHook(
      ({ defaults }) => useFireteamSelection(defaults),
      {
        initialProps: {
          defaults: { u1: 'c1', u2: undefined } as Record<
            string,
            string | undefined
          >,
        },
      },
    );

    act(() => {
      result.current.selectMemberCharacter('u2', 'c3');
    });
    expect(result.current.draftCharacters).toEqual({ u2: 'c3' });

    act(() => {
      result.current.selectMemberCharacter('u2', null);
    });
    expect(result.current.draftCharacters).toEqual({});
  });

  it('prunes stale drafts when defaultCharacters updates on revalidation or start resolution', () => {
    const { result, rerender } = renderHook(
      ({ defaults }) => useFireteamSelection(defaults),
      {
        initialProps: {
          defaults: { u1: 'c1', u2: undefined } as Record<
            string,
            string | undefined
          >,
        },
      },
    );

    act(() => {
      result.current.selectMemberCharacter('u1', 'c2');
      result.current.selectMemberCharacter('u2', 'c4');
    });
    expect(result.current.draftCharacters).toEqual({ u1: 'c2', u2: 'c4' });

    rerender({ defaults: { u1: 'c2', u2: undefined } });
    expect(result.current.draftCharacters).toEqual({ u2: 'c4' });
  });

  it('toggles excluded members for bulk start', () => {
    const { result } = renderHook(() => useFireteamSelection({ u1: 'c1' }));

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
