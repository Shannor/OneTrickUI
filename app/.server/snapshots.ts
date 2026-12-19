import {
  type CharacterSnapshot,
  getSimilarSnapshots,
  getSnapshot,
  getSnapshotSessions,
} from '~/api';

const snapshotFetchCache = new WeakMap<
  Request,
  Map<string, ReturnType<typeof getSnapshot<false>>>
>();

const similarFetchCache = new WeakMap<
  Request,
  Map<string, ReturnType<typeof getSimilarSnapshots<false>>>
>();

const snapshotSessionsFetchCache = new WeakMap<
  Request,
  Map<string, ReturnType<typeof getSnapshotSessions<false>>>
>();

export function snapshotBelongsToProfile(
  snapshot: Pick<CharacterSnapshot, 'userId' | 'characterId'>,
  userId: string,
  characterId: string,
): boolean {
  return snapshot.userId === userId && snapshot.characterId === characterId;
}

/**
 * Per-request deduplicated fetch for `getSnapshot` so parent and child loadout
 * loaders share one backend lookup when they verify snapshot ownership.
 */
export function getCachedSnapshot(
  request: Request | undefined,
  snapshotId: string,
) {
  const callApi = () => getSnapshot({ path: { snapshotId } });

  if (!request) {
    return callApi();
  }

  let map = snapshotFetchCache.get(request);
  if (!map) {
    map = new Map();
    snapshotFetchCache.set(request, map);
  }

  const existing = map.get(snapshotId);
  if (existing) {
    return existing;
  }

  const promise = callApi();
  map.set(snapshotId, promise);
  return promise;
}

export function requestTargetsSimilarRoute(request: Request): boolean {
  try {
    const { pathname } = new URL(request.url);
    return /\/similar(?:\.data)?\/?$/.test(pathname);
  } catch {
    return false;
  }
}

export function requestTargetsSessionsRoute(request: Request): boolean {
  try {
    const { pathname } = new URL(request.url);
    return /\/sessions(?:\.data)?\/?$/.test(pathname);
  } catch {
    return false;
  }
}

/**
 * Per-request deduplicated fetch for `getSimilarSnapshots`.
 * When the incoming request targets `/loadouts/:snapshotId/similar`, upgrades
 * `includeStats` to `true` so `routes/loadout` and `routes/loadout-similar`
 * share a single backend request instead of firing twice.
 */
export function getCachedSimilarSnapshots(
  request: Request | undefined,
  snapshotId: string,
  options?: { includeStats?: boolean },
) {
  const includeStats =
    Boolean(options?.includeStats) ||
    (request ? requestTargetsSimilarRoute(request) : false);

  const callApi = () =>
    getSimilarSnapshots({
      path: { snapshotId },
      query: { includeStats },
    });

  if (!request) {
    return callApi();
  }

  let map = similarFetchCache.get(request);
  if (!map) {
    map = new Map();
    similarFetchCache.set(request, map);
  }

  const cacheKey = `${snapshotId}:${includeStats ? 'stats' : 'nostats'}`;
  const existing = map.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = callApi();
  map.set(cacheKey, promise);
  return promise;
}

/**
 * Per-request deduplicated fetch for `getSnapshotSessions` so `routes/loadout`
 * and `routes/loadout-sessions` share a single backend request when landing
 * directly on `/loadouts/:snapshotId/sessions`.
 */
export function getCachedSnapshotSessions(
  request: Request | undefined,
  snapshotId: string,
) {
  const callApi = () =>
    getSnapshotSessions({
      path: { snapshotId },
    });

  if (!request) {
    return callApi();
  }

  let map = snapshotSessionsFetchCache.get(request);
  if (!map) {
    map = new Map();
    snapshotSessionsFetchCache.set(request, map);
  }

  const existing = map.get(snapshotId);
  if (existing) {
    return existing;
  }

  const promise = callApi();
  map.set(snapshotId, promise);
  return promise;
}
