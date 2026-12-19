import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSimilarSnapshots, getSnapshot, getSnapshotSessions } from '~/api';
import { apiOk } from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeSession } from '~/test/session-fixtures';

import {
  getCachedSimilarSnapshots,
  getCachedSnapshot,
  getCachedSnapshotSessions,
  requestTargetsSessionsRoute,
  requestTargetsSimilarRoute,
  snapshotBelongsToProfile,
} from './snapshots';

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getSimilarSnapshots: vi.fn(),
    getSnapshot: vi.fn(),
    getSnapshotSessions: vi.fn(),
  };
});

describe('snapshots server helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('requestTargetsSimilarRoute', () => {
    it('matches /similar, /similar/, and /similar.data routes', () => {
      expect(
        requestTargetsSimilarRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar',
          ),
        ),
      ).toBe(true);
      expect(
        requestTargetsSimilarRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar/',
          ),
        ),
      ).toBe(true);
      expect(
        requestTargetsSimilarRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar.data',
          ),
        ),
      ).toBe(true);
    });

    it('returns false for non-similar loadout routes and invalid URLs', () => {
      expect(
        requestTargetsSimilarRoute(
          new Request('http://localhost/profile/u1/c/c1/loadouts/snap-1'),
        ),
      ).toBe(false);
      expect(
        requestTargetsSimilarRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/metrics',
          ),
        ),
      ).toBe(false);
      expect(
        requestTargetsSimilarRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar/extra',
          ),
        ),
      ).toBe(false);
      expect(
        requestTargetsSimilarRoute({ url: 'not-a-valid-url' } as Request),
      ).toBe(false);
    });
  });

  describe('getCachedSimilarSnapshots', () => {
    it('explicitly sends includeStats: false for non-similar routes when options.includeStats is omitted or false', async () => {
      vi.mocked(getSimilarSnapshots).mockResolvedValue(
        apiOk({ target: makeSnapshot({ id: 'snap-1' }), items: [] }),
      );

      const reqDefault = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1',
      );
      await getCachedSimilarSnapshots(reqDefault, 'snap-1');

      expect(getSimilarSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: false },
      });

      const reqExplicitFalse = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/metrics',
      );
      await getCachedSimilarSnapshots(reqExplicitFalse, 'snap-1', {
        includeStats: false,
      });

      expect(getSimilarSnapshots).toHaveBeenLastCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: false },
      });
    });

    it('explicitly sends includeStats: true when requested via options', async () => {
      vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
        apiOk({ target: makeSnapshot({ id: 'snap-1' }), items: [] }),
      );

      const req = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1',
      );
      await getCachedSimilarSnapshots(req, 'snap-1', { includeStats: true });

      expect(getSimilarSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: true },
      });
    });

    it('upgrades includeStats to true when the request targets /similar or /similar.data', async () => {
      vi.mocked(getSimilarSnapshots).mockResolvedValue(
        apiOk({ target: makeSnapshot({ id: 'snap-1' }), items: [] }),
      );

      const similarReq = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar',
      );
      await getCachedSimilarSnapshots(similarReq, 'snap-1');

      expect(getSimilarSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: true },
      });

      const similarDataReq = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar.data',
      );
      await getCachedSimilarSnapshots(similarDataReq, 'snap-1', {
        includeStats: false,
      });

      expect(getSimilarSnapshots).toHaveBeenLastCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: true },
      });
    });

    it('deduplicates calls within the same Request and isolates separate Requests', async () => {
      vi.mocked(getSimilarSnapshots).mockImplementation(() =>
        Promise.resolve(
          apiOk({ target: makeSnapshot({ id: 'snap-1' }), items: [] }),
        ),
      );

      const req1 = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar',
      );
      const p1 = getCachedSimilarSnapshots(req1, 'snap-1');
      const p2 = getCachedSimilarSnapshots(req1, 'snap-1', {
        includeStats: true,
      });

      expect(p1).toBe(p2);
      await Promise.all([p1, p2]);
      expect(getSimilarSnapshots).toHaveBeenCalledTimes(1);

      const req2 = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar',
      );
      const p3 = getCachedSimilarSnapshots(req2, 'snap-1');

      expect(p3).not.toBe(p1);
      await p3;
      expect(getSimilarSnapshots).toHaveBeenCalledTimes(2);
    });

    it('passes explicit query.includeStats when request is undefined', async () => {
      vi.mocked(getSimilarSnapshots).mockResolvedValue(
        apiOk({ target: makeSnapshot({ id: 'snap-1' }), items: [] }),
      );

      await getCachedSimilarSnapshots(undefined, 'snap-1');
      expect(getSimilarSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: false },
      });

      await getCachedSimilarSnapshots(undefined, 'snap-1', {
        includeStats: true,
      });
      expect(getSimilarSnapshots).toHaveBeenLastCalledWith({
        path: { snapshotId: 'snap-1' },
        query: { includeStats: true },
      });
    });
  });

  describe('requestTargetsSessionsRoute', () => {
    it('matches /sessions, /sessions/, and /sessions.data routes', () => {
      expect(
        requestTargetsSessionsRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions',
          ),
        ),
      ).toBe(true);
      expect(
        requestTargetsSessionsRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions/',
          ),
        ),
      ).toBe(true);
      expect(
        requestTargetsSessionsRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions.data',
          ),
        ),
      ).toBe(true);
    });

    it('returns false for non-sessions loadout routes and invalid URLs', () => {
      expect(
        requestTargetsSessionsRoute(
          new Request('http://localhost/profile/u1/c/c1/loadouts/snap-1'),
        ),
      ).toBe(false);
      expect(
        requestTargetsSessionsRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/similar',
          ),
        ),
      ).toBe(false);
      expect(
        requestTargetsSessionsRoute(
          new Request(
            'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions/extra',
          ),
        ),
      ).toBe(false);
      expect(
        requestTargetsSessionsRoute({ url: 'not-a-valid-url' } as Request),
      ).toBe(false);
    });
  });

  describe('getCachedSnapshotSessions', () => {
    it('deduplicates calls within the same Request and isolates separate Requests and snapshots', async () => {
      vi.mocked(getSnapshotSessions).mockImplementation(({ path }) =>
        Promise.resolve(
          apiOk({
            items: [makeSession({ id: `session-${path.snapshotId}` })],
            loadoutStats: {},
          }),
        ),
      );

      const req1 = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions',
      );
      const p1 = getCachedSnapshotSessions(req1, 'snap-1');
      const p2 = getCachedSnapshotSessions(req1, 'snap-1');

      expect(p1).toBe(p2);
      await Promise.all([p1, p2]);
      expect(getSnapshotSessions).toHaveBeenCalledTimes(1);
      expect(getSnapshotSessions).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
      });

      const pOtherSnapshot = getCachedSnapshotSessions(req1, 'snap-2');
      expect(pOtherSnapshot).not.toBe(p1);
      await pOtherSnapshot;
      expect(getSnapshotSessions).toHaveBeenCalledTimes(2);

      const req2 = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1/sessions',
      );
      const p3 = getCachedSnapshotSessions(req2, 'snap-1');
      expect(p3).not.toBe(p1);
      await p3;
      expect(getSnapshotSessions).toHaveBeenCalledTimes(3);
    });

    it('calls getSnapshotSessions directly when request is undefined', async () => {
      vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
        apiOk({ items: [], loadoutStats: {} }),
      );

      await getCachedSnapshotSessions(undefined, 'snap-1');
      expect(getSnapshotSessions).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-1' },
      });
    });
  });
  describe('getCachedSnapshot', () => {
    it('shares one lookup per Request and snapshot', async () => {
      vi.mocked(getSnapshot).mockImplementation(() =>
        Promise.resolve(apiOk(makeSnapshot({ id: 'snap-1' }))),
      );
      const req = new Request(
        'http://localhost/profile/u1/c/c1/loadouts/snap-1',
      );

      const p1 = getCachedSnapshot(req, 'snap-1');
      expect(getCachedSnapshot(req, 'snap-1')).toBe(p1);
      await p1;
      expect(getSnapshot).toHaveBeenCalledTimes(1);

      await getCachedSnapshot(new Request(req.url), 'snap-1');
      expect(getSnapshot).toHaveBeenCalledTimes(2);
    });
  });

  describe('snapshotBelongsToProfile', () => {
    it('requires both the user and the character to match', () => {
      const snapshot = makeSnapshot({ userId: 'u1', characterId: 'c1' });
      expect(snapshotBelongsToProfile(snapshot, 'u1', 'c1')).toBe(true);
      expect(snapshotBelongsToProfile(snapshot, 'u2', 'c1')).toBe(false);
      expect(snapshotBelongsToProfile(snapshot, 'u1', 'c2')).toBe(false);
    });
  });
});
