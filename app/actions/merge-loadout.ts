import { isRouteErrorResponse } from 'react-router';
import { getAuth } from '~/.server/auth';
import { optOutPublicCache } from '~/.server/cache-control';
import { isGlobalLoadoutCompareEnabled } from '~/.server/global-loadout-compare';
import { getRequestLogger } from '~/.server/logger';
import { isMergedBuildReviewEnabled } from '~/.server/merged-build-review';
import { isSimilarityV2Enabled } from '~/.server/similarity-v2';
import { getCachedSimilarSnapshots } from '~/.server/snapshots';
import { getSessionDetail, getSnapshot, mergeSnapshots } from '~/api';
import type { MergeGearComparison } from '~/components/merge-loadout/merge-loadout-utils';
import { areSnapshotsCompatible } from '~/hooks/use-loadout';
import type { SimilarLoadoutMergeResult } from '~/lib/global-loadout-compare';
import { getSessionLoadoutCompatibilityKey } from '~/lib/session-loadout';

import type { Route } from './+types/merge-loadout';

export async function loader({ request, context }: Route.LoaderArgs) {
  optOutPublicCache(context);
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');
  const baseId = url.searchParams.get('baseSnapshotId');
  const auth = await getAuth(request);
  const mergedBuildReviewEnabled = isMergedBuildReviewEnabled();
  const unavailable = {
    mergedBuildReviewEnabled,
    baseSnapshot: null,
    availableSnapshots: [],
    gearComparisons: undefined,
  };

  if (!auth || !sessionId || !baseId) return unavailable;

  const { data: detail } = await getSessionDetail({ path: { sessionId } });
  if (!detail || detail.session.userId !== auth.id) return unavailable;

  if (!Object.hasOwn(detail.loadouts, baseId)) return unavailable;
  const base = detail.loadouts[baseId];
  const key = base && getSessionLoadoutCompatibilityKey(base);
  if (!key) return unavailable;

  const candidates = Object.values(detail.loadouts).filter(
    (loadout) =>
      loadout.id !== baseId &&
      loadout.characterId === base.characterId &&
      getSessionLoadoutCompatibilityKey(loadout) === key,
  );
  if (!candidates.length) return unavailable;

  const [baseSnapshot, ...snapshots] = await Promise.all(
    [base, ...candidates].map(async (loadout) => {
      const { data: snapshot } = await getSnapshot({
        path: { snapshotId: loadout.id },
      });
      return snapshot?.userId === auth.id &&
        snapshot.characterId === detail.session.characterId
        ? snapshot
        : undefined;
    }),
  );
  if (!baseSnapshot) return unavailable;

  const availableSnapshots = snapshots
    .filter((snapshot) => snapshot !== undefined)
    .filter((snapshot) => areSnapshotsCompatible(baseSnapshot, snapshot));

  let gearComparisons: Map<string, MergeGearComparison> | undefined;
  if (isSimilarityV2Enabled() && availableSnapshots.length > 0) {
    gearComparisons = new Map();
    const log = getRequestLogger(context);
    const errorMessage = 'Failed to fetch merge gear comparisons';
    let comparisonResult;
    try {
      comparisonResult = await getCachedSimilarSnapshots(
        request,
        baseSnapshot.id,
      );
    } catch (error) {
      log.error(errorMessage, {
        snapshot: { id: baseSnapshot.id },
        gearComparison: {
          errorName: error instanceof Error ? error.name : undefined,
        },
      });
      return {
        baseSnapshot,
        availableSnapshots,
        gearComparisons,
        mergedBuildReviewEnabled,
      };
    }

    const { data, error, response } = comparisonResult;
    if (error) {
      log.error(errorMessage, {
        snapshot: { id: baseSnapshot.id },
        gearComparison: response
          ? { status: response.status }
          : { failure: 'transport' },
      });
    }

    const candidateIds = new Set(availableSnapshots.map(({ id }) => id));
    for (const { snapshot, weaponTraits, armorSets, subclass } of data?.items ??
      []) {
      if (candidateIds.has(snapshot.id)) {
        gearComparisons.set(snapshot.id, { weaponTraits, armorSets, subclass });
      }
    }
  }

  return {
    baseSnapshot,
    availableSnapshots,
    gearComparisons,
    mergedBuildReviewEnabled,
  };
}

export async function action({
  request,
  context,
}: Route.ActionArgs): Promise<SimilarLoadoutMergeResult> {
  const log = getRequestLogger(context);
  log.set({ action: 'mergeLoadout', route: 'actions/merge-loadout' });
  const formData = await request.formData();

  const auth = await getAuth(request);
  if (!auth) {
    return { ok: false, error: 'No auth token' };
  }

  const rawBaseId =
    formData.get('baseLoadoutId') ??
    formData.get('targetSnapshotId') ??
    formData.get('snapshotId');
  const baseLoadoutId = typeof rawBaseId === 'string' ? rawBaseId.trim() : '';

  const rawValues = [
    ...formData.getAll('sourceSnapshotIds'),
    ...formData.getAll('sourceSnapshotId'),
    ...formData.getAll('targetLoadoutId'),
  ];

  const sourceSnapshotIds = Array.from(
    new Set(
      rawValues
        .filter((v): v is string => typeof v === 'string')
        .flatMap((val) => {
          const trimmed = val.trim();
          if (!trimmed) return [];
          if (trimmed.startsWith('[')) {
            try {
              const parsed = JSON.parse(trimmed);
              if (Array.isArray(parsed)) {
                return parsed.map(String).filter(Boolean);
              }
            } catch {
              // ignore invalid JSON
            }
          }
          return trimmed
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        }),
    ),
  ).filter((id) => id !== baseLoadoutId);

  if (!baseLoadoutId || sourceSnapshotIds.length === 0) {
    return { ok: false, error: 'Invalid submission' };
  }

  log.set({
    user: { id: auth.id },
    loadoutMerge: {
      baseLoadoutId,
      sourceSnapshotIds,
    },
  });

  try {
    const result = await mergeSnapshots({
      path: {
        snapshotId: baseLoadoutId,
      },
      body: {
        sourceSnapshotIds,
      },
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        'X-User-ID': auth.id,
      },
    });

    if (result?.error || result?.data !== true) {
      const errorMessage = result?.error?.message || 'Failed to merge loadouts';
      log.error('Failed to merge loadouts', {
        loadoutMerge: {
          baseLoadoutId,
          error: result?.error,
        },
      });
      return {
        ok: false,
        error: errorMessage,
      };
    }

    const characterId = formData.get('compareCharacterId');
    if (
      isGlobalLoadoutCompareEnabled() &&
      typeof characterId === 'string' &&
      /^[\w-]+$/.test(characterId)
    ) {
      return {
        ok: true,
        compareCleanup: {
          characterPath: `/profile/${auth.id}/c/${characterId}`,
          sourceIds: sourceSnapshotIds,
        },
      };
    }
    return { ok: true };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : 'Failed to merge loadouts';
    log.error(err instanceof Error ? err : errorMessage, {
      loadoutMerge: {
        baseLoadoutId,
        sourceSnapshotIds,
      },
    });
    return {
      ok: false,
      error: errorMessage,
    };
  }
}

export async function clientAction({ serverAction }: Route.ClientActionArgs) {
  try {
    return await serverAction();
  } catch (err) {
    if (isRouteErrorResponse(err)) {
      const statusDetail = err.statusText
        ? `${err.status} ${err.statusText}`
        : String(err.status);
      return {
        ok: false,
        error: `Failed to merge loadouts (${statusDetail}). Please try again.`,
      };
    }
    return {
      ok: false,
      error:
        'Network error while merging loadouts. Please check your connection and try again.',
    };
  }
}
