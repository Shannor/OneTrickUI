import { createLogger, withAuditMethods } from 'evlog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { loggerContext } from '~/.server/logger';
import {
  type CharacterSnapshot,
  type SessionLoadout,
  getSessionDetail,
  getSimilarSnapshots,
  getSnapshot,
  mergeSnapshots,
} from '~/api';
import { createClient } from '~/api/client';
import { getSimilarSnapshots as fetchSimilarSnapshots } from '~/api/sdk.gen';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import {
  makeItemSnapshot,
  makeSimilarSnapshot,
  makeSimilarityGearComparison,
  makeSnapshot,
} from '~/test/loadout-fixtures';
import {
  makeActionArgs,
  makeFormRequest,
  makeLoaderArgs,
} from '~/test/router-helpers';
import {
  makeSession,
  makeSessionDetail,
  makeSessionLoadout,
  makeSessionLoadoutWeapon,
} from '~/test/session-fixtures';

import { action, clientAction, loader } from './merge-loadout';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', () => ({
  mergeSnapshots: vi.fn(),
  getSessionDetail: vi.fn(),
  getSimilarSnapshots: vi.fn(),
  getSnapshot: vi.fn(),
}));

describe('merge-loadout action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns { ok: false, error } when unauthenticated', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      targetLoadoutId: 'source-1',
    });

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({ ok: false, error: 'No auth token' });
  });

  it('supports single sourceSnapshotId / targetLoadoutId', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
      }),
    );
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      targetLoadoutId: 'source-1',
    });

    const result = await action(makeActionArgs({ request }));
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
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
      }),
    );
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      sourceSnapshotIds: ['target-1', 'source-1', 'source-2'],
    });

    const result = await action(makeActionArgs({ request }));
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
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
      }),
    );
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Snapshots are incompatible for merge',
        }),
        400,
      ),
    );

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      targetLoadoutId: 'source-bad',
    });

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'Snapshots are incompatible for merge',
    });
  });

  it('catches thrown backend/network exceptions without crashing the route', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
      }),
    );
    vi.mocked(mergeSnapshots).mockRejectedValueOnce(
      new Error('connect ECONNREFUSED 127.0.0.1:8080'),
    );

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      sourceSnapshotIds: 'source-1',
    });

    const result = await action(makeActionArgs({ request }));
    expect(result).toEqual({
      ok: false,
      error: 'connect ECONNREFUSED 127.0.0.1:8080',
    });
  });

  it('parses comma-separated sourceSnapshotIds from a single form field', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
      }),
    );
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    const request = makeFormRequest('http://localhost/action/merge-loadout', {
      baseLoadoutId: 'target-1',
      sourceSnapshotIds: 'source-1,source-2,target-1,source-1',
    });

    const result = await action(makeActionArgs({ request }));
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
      ...makeActionArgs({
        request: new Request('http://localhost/action/merge-loadout', {
          method: 'POST',
        }),
        params: {},
      }),
      serverAction: () => Promise.reject(new TypeError('Failed to fetch')),
    });

    expect(result).toEqual({
      ok: false,
      error:
        'Network error while merging loadouts. Please check your connection and try again.',
    });
  });

  it('clientAction reports HTTP status when serverAction rejects with a route error response', async () => {
    const result = await clientAction({
      ...makeActionArgs({
        request: new Request('http://localhost/action/merge-loadout', {
          method: 'POST',
        }),
        params: {},
      }),
      serverAction: () =>
        Promise.reject({
          status: 403,
          statusText: 'Forbidden',
          internal: false,
          data: '403 Forbidden',
        }),
    });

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
  const args = makeLoaderArgs({ request, params: {} });

  function makeLoadout(id: string, subclassHash = 1n): SessionLoadout {
    return makeSessionLoadout({
      id,
      name: id,
      characterId: 'char-1',
      subclass: { itemHash: subclassHash, name: 'Solar' },
      weapons: [KINETIC_BUCKET, ENERGY_BUCKET].map((bucketHash) =>
        makeSessionLoadoutWeapon({
          bucketHash: BigInt(bucketHash),
          itemHash: 10n,
          instanceId: `instance-${bucketHash}`,
          name: 'Weapon',
        }),
      ),
    });
  }

  function makeMergeSnapshot(id: string, userId = 'user-1'): CharacterSnapshot {
    return makeSnapshot({
      id,
      userId,
      characterId: 'char-1',
      name: id,
      hash: id,
      loadout: {
        [KINETIC_BUCKET]: makeItemSnapshot({
          itemHash: 10n,
          instanceId: `instance-${KINETIC_BUCKET}`,
          bucketHash: BigInt(KINETIC_BUCKET),
        }),
        [ENERGY_BUCKET]: makeItemSnapshot({
          itemHash: 10n,
          instanceId: `instance-${ENERGY_BUCKET}`,
          bucketHash: BigInt(ENERGY_BUCKET),
        }),
        [SUBCLASS_BUCKET]: makeItemSnapshot({
          itemHash: 1n,
          instanceId: `instance-${SUBCLASS_BUCKET}`,
          bucketHash: BigInt(SUBCLASS_BUCKET),
        }),
      },
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    'off',
    'default',
    'http error',
    'transport error',
    'rejected',
  ] as const)(
    'hydrates eligible candidates when comparison is %s',
    async (preview) => {
      vi.stubEnv(
        'ENABLE_SIMILARITY_V2',
        preview === 'off' ? 'false' : undefined,
      );
      const previewArgs = makeLoaderArgs({
        request: request.clone(),
        params: {},
      });
      const log = withAuditMethods(createLogger());
      const logError = vi.spyOn(log, 'error');
      previewArgs.context.set(loggerContext, log);
      vi.mocked(getAuth).mockResolvedValueOnce(
        makeAuthResponse({ id: 'user-1' }),
      );
      vi.mocked(getSessionDetail).mockResolvedValueOnce(
        apiOk(
          makeSessionDetail({
            session: makeSession({ userId: 'user-1', characterId: 'char-1' }),
            loadouts: {
              base: makeLoadout('base'),
              compatible: makeLoadout('compatible'),
              differentSubclass: makeLoadout('differentSubclass', 2n),
              otherUser: makeLoadout('otherUser'),
            },
          }),
        ),
      );
      const base = makeMergeSnapshot('base');
      const compatible = makeMergeSnapshot('compatible');
      for (const snapshot of [
        base,
        compatible,
        makeMergeSnapshot('otherUser', 'user-2'),
      ]) {
        vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(snapshot));
      }

      const comparison = makeSimilarityGearComparison();
      if (preview === 'default') {
        vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
          apiOk({
            target: base,
            items: [
              makeSimilarSnapshot({ snapshot: compatible, ...comparison }),
              makeSimilarSnapshot({
                snapshot: makeMergeSnapshot('other-session'),
              }),
            ],
          }),
        );
      } else if (preview === 'http error') {
        vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
          apiError(
            makeOneTrickError({ message: 'Comparison unavailable' }),
            500,
          ),
        );
      } else if (preview === 'transport error') {
        const client = createClient({
          baseUrl: 'http://localhost',
          fetch: vi.fn().mockRejectedValue(new TypeError('Network error')),
        });
        vi.mocked(getSimilarSnapshots).mockImplementationOnce((options) =>
          fetchSimilarSnapshots({ ...options, client }),
        );
      } else if (preview === 'rejected') {
        vi.mocked(getSimilarSnapshots).mockRejectedValueOnce(
          new SyntaxError('Invalid comparison response'),
        );
      }

      await expect(loader(previewArgs)).resolves.toEqual({
        mergedBuildReviewEnabled: true,
        baseSnapshot: base,
        availableSnapshots: [compatible],
        gearComparisons:
          preview === 'off'
            ? undefined
            : new Map(
                preview === 'default' ? [[compatible.id, comparison]] : [],
              ),
      });
      expect(getSimilarSnapshots).toHaveBeenCalledTimes(
        preview === 'off' ? 0 : 1,
      );
      if (preview === 'http error') {
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          'Failed to fetch merge gear comparisons',
          {
            snapshot: { id: 'base' },
            gearComparison: { status: 500 },
          },
        );
      } else if (preview === 'transport error') {
        expect(logError).toHaveBeenCalledExactlyOnceWith(
          'Failed to fetch merge gear comparisons',
          {
            snapshot: { id: 'base' },
            gearComparison: { failure: 'transport' },
          },
        );
      }
      expect(
        vi
          .mocked(getSnapshot)
          .mock.calls.map(([options]) => options.path.snapshotId),
      ).toEqual(['base', 'compatible', 'otherUser']);
    },
  );

  it('returns no snapshots when the viewer does not own the session', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'viewer' }),
    );
    vi.mocked(getSessionDetail).mockResolvedValueOnce(
      apiOk(
        makeSessionDetail({
          session: makeSession({ userId: 'user-1' }),
        }),
      ),
    );

    await expect(loader(args)).resolves.toEqual({
      mergedBuildReviewEnabled: true,
      baseSnapshot: null,
      availableSnapshots: [],
      gearComparisons: undefined,
    });
    expect(getSnapshot).not.toHaveBeenCalled();
  });
});
