import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import {
  type CharacterSnapshot,
  type SessionLoadout,
  getSessionDetail,
  getSnapshot,
  mergeSnapshots,
} from '~/api';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';

import { action, clientAction, loader } from './merge-loadout';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  mergeSnapshots: vi.fn(),
  getSessionDetail: vi.fn(),
  getSnapshot: vi.fn(),
}));

describe('merge-loadout action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns { ok: false, error } when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const formData = new FormData();
    formData.append('baseLoadoutId', 'target-1');
    formData.append('targetLoadoutId', 'source-1');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({ ok: false, error: 'No auth token' });
  });

  it('supports single sourceSnapshotId / targetLoadoutId', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-1',
      accessToken: 'token-abc',
    } as any);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce({
      data: true,
      error: undefined,
    } as any);

    const formData = new FormData();
    formData.append('baseLoadoutId', 'target-1');
    formData.append('targetLoadoutId', 'source-1');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({ ok: true });
    expect(mergeSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'target-1' },
      body: { sourceSnapshotIds: ['source-1'] },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-User-ID': 'user-1',
      },
    });
  });

  it('supports batch sourceSnapshotIds and strips accidental self-merge IDs', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-1',
      accessToken: 'token-abc',
    } as any);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce({
      data: true,
      error: undefined,
    } as any);

    const formData = new FormData();
    formData.append('baseLoadoutId', 'target-1');
    formData.append('sourceSnapshotIds', 'target-1');
    formData.append('sourceSnapshotIds', 'source-1');
    formData.append('sourceSnapshotIds', 'source-2');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({ ok: true });
    expect(mergeSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'target-1' },
      body: { sourceSnapshotIds: ['source-1', 'source-2'] },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-User-ID': 'user-1',
      },
    });
  });

  it('returns { ok: false, error } when mergeSnapshots API returns an error', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-1',
      accessToken: 'token-abc',
    } as any);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Snapshots are incompatible for merge' },
    } as any);

    const formData = new FormData();
    formData.append('baseLoadoutId', 'target-1');
    formData.append('targetLoadoutId', 'source-bad');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({
      ok: false,
      error: 'Snapshots are incompatible for merge',
    });
  });

  it('catches thrown backend/network exceptions without crashing the route', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-1',
      accessToken: 'token-abc',
    } as any);
    vi.mocked(mergeSnapshots).mockRejectedValueOnce(
      new Error('connect ECONNREFUSED 127.0.0.1:8080'),
    );

    const formData = new FormData();
    formData.append('baseLoadoutId', 'target-1');
    formData.append('sourceSnapshotIds', 'source-1');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({
      ok: false,
      error: 'connect ECONNREFUSED 127.0.0.1:8080',
    });
  });

  it('parses comma-separated sourceSnapshotIds from a single form field', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({
      id: 'user-1',
      accessToken: 'token-abc',
    } as any);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce({
      data: { mergedCount: 2 },
      error: undefined,
    } as any);

    const formData = new FormData();
    formData.set('baseLoadoutId', 'target-1');
    formData.set('sourceSnapshotIds', 'source-1,source-2,target-1,source-1');

    const request = new Request('http://localhost/action/merge-loadout', {
      method: 'POST',
      body: formData,
    });

    const result = await action({ request, context: new Map() } as any);
    expect(result).toEqual({ ok: true });
    expect(mergeSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'target-1' },
      body: { sourceSnapshotIds: ['source-1', 'source-2'] },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-User-ID': 'user-1',
      },
    });
  });

  it('clientAction catches Failed to fetch errors instead of bubbling to root ErrorBoundary', async () => {
    const result = await clientAction({
      serverAction: () => Promise.reject(new TypeError('Failed to fetch')),
    } as any);

    expect(result).toEqual({
      ok: false,
      error:
        'Network error while merging loadouts. Please check your connection and try again.',
    });
  });

  it('clientAction reports HTTP status when serverAction rejects with a route error response', async () => {
    const result = await clientAction({
      serverAction: () =>
        Promise.reject({
          status: 403,
          statusText: 'Forbidden',
          internal: false,
          data: '403 Forbidden',
        }),
    } as any);

    expect(result).toEqual({
      ok: false,
      error: 'Failed to merge loadouts (403 Forbidden). Please try again.',
    });
  });
});

describe('merge preview loader', () => {
  const request = new Request(
    'http://localhost/action/merge-loadout?sessionId=sess-1&baseSnapshotId=base',
  );
  const args = { request, context: new Map() } as unknown as Parameters<
    typeof loader
  >[0];

  function makeLoadout(id: string, subclassHash = 1n): SessionLoadout {
    return {
      id,
      name: id,
      characterId: 'char-1',
      stats: [],
      subclass: { itemHash: subclassHash, name: 'Solar' },
      weapons: [KINETIC_BUCKET, ENERGY_BUCKET].map((bucketHash) => ({
        bucketHash: BigInt(bucketHash),
        itemHash: 10n,
        instanceId: `instance-${bucketHash}`,
        name: 'Weapon',
        tierType: 5,
        catalystState: 'none',
        isEnhanced: false,
        sockets: [],
      })),
    };
  }

  function makeSnapshot(id: string, userId = 'user-1'): CharacterSnapshot {
    return {
      id,
      userId,
      characterId: 'char-1',
      name: id,
      hash: id,
      createdAt: new Date(),
      updatedAt: new Date(),
      loadout: {
        [KINETIC_BUCKET]: {
          itemHash: 10n,
          instanceId: `instance-${KINETIC_BUCKET}`,
        },
        [ENERGY_BUCKET]: {
          itemHash: 10n,
          instanceId: `instance-${ENERGY_BUCKET}`,
        },
        [SUBCLASS_BUCKET]: { itemHash: 1n },
      } as unknown as CharacterSnapshot['loadout'],
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hydrates only compatible candidates and keeps only snapshots the session owner can merge', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({ id: 'user-1' } as Awaited<
      ReturnType<typeof getAuth>
    >);
    vi.mocked(getSessionDetail).mockResolvedValueOnce({
      data: {
        session: { userId: 'user-1', characterId: 'char-1' },
        loadouts: {
          base: makeLoadout('base'),
          compatible: makeLoadout('compatible'),
          differentSubclass: makeLoadout('differentSubclass', 2n),
          otherUser: makeLoadout('otherUser'),
        },
      },
    } as unknown as Awaited<ReturnType<typeof getSessionDetail>>);
    const base = makeSnapshot('base');
    const compatible = makeSnapshot('compatible');
    for (const snapshot of [
      base,
      compatible,
      makeSnapshot('otherUser', 'user-2'),
    ]) {
      vi.mocked(getSnapshot).mockResolvedValueOnce({
        data: snapshot,
      } as Awaited<ReturnType<typeof getSnapshot>>);
    }

    await expect(loader(args)).resolves.toEqual({
      baseSnapshot: base,
      availableSnapshots: [compatible],
    });
    expect(
      vi
        .mocked(getSnapshot)
        .mock.calls.map(([options]) => options.path.snapshotId),
    ).toEqual(['base', 'compatible', 'otherUser']);
  });

  it('returns no snapshots when the viewer does not own the session', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce({ id: 'viewer' } as Awaited<
      ReturnType<typeof getAuth>
    >);
    vi.mocked(getSessionDetail).mockResolvedValueOnce({
      data: { session: { userId: 'user-1' } },
    } as unknown as Awaited<ReturnType<typeof getSessionDetail>>);

    await expect(loader(args)).resolves.toEqual({
      baseSnapshot: null,
      availableSnapshots: [],
    });
    expect(getSnapshot).not.toHaveBeenCalled();
  });
});
