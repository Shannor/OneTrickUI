import type { ShouldRevalidateFunctionArgs } from 'react-router';
import { getAuth } from '~/.server/auth';
import { optOutPublicCache } from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { isMergedBuildReviewEnabled } from '~/.server/merged-build-review';
import { isSimilarityV2Enabled } from '~/.server/similarity-v2';
import { getCachedSimilarSnapshots } from '~/.server/snapshots';
import { Empty } from '~/components/empty';
import { SimilarLoadoutsView } from '~/components/similar-loadouts';
import { slimSimilarSnapshotPage } from '~/hooks/use-loadout';
import {
  useLoadoutData,
  useOptionalProfileData,
} from '~/hooks/use-route-loaders';
import { LOADOUT_COMPARE_PARAM } from '~/lib/query-params';

import type { Route } from './+types/loadout-similar';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  optOutPublicCache(context);
  const log = getRequestLogger(context);
  const { id, snapshotId } = params;
  const similarityV2Enabled = isSimilarityV2Enabled();
  const mergedBuildReviewEnabled = isMergedBuildReviewEnabled();
  log.set({
    route: 'routes/loadout-similar',
    snapshot: { id: snapshotId },
    similarityV2Enabled,
  });

  if (request) {
    const auth = await getAuth(request);
    if (!auth?.id || auth.id !== id) {
      log.set({ snapshot: { id: snapshotId, skippedNonOwner: true } });
      return {
        similarData: null,
        error: null,
        similarityV2Enabled,
        mergedBuildReviewEnabled,
      };
    }
  }

  try {
    const { data, error } = await getCachedSimilarSnapshots(
      request,
      snapshotId,
      { includeStats: true },
    );

    if (error || !data) {
      log.error('Failed to fetch similar snapshots in loader', {
        snapshot: { id: snapshotId, error },
      });
      return {
        similarData: null,
        error:
          (error as { message?: string })?.message ||
          'Failed to load similar loadouts',
        similarityV2Enabled,
        mergedBuildReviewEnabled,
      };
    }

    log.set({
      snapshot: { id: snapshotId, similarCount: data.items?.length ?? 0 },
    });

    return {
      similarData: slimSimilarSnapshotPage(data, {
        includeWeaponTraits: similarityV2Enabled,
      }),
      error: null,
      similarityV2Enabled,
      mergedBuildReviewEnabled,
    };
  } catch (err) {
    log.error(
      err instanceof Error
        ? err
        : 'Failed to fetch similar snapshots in loader',
      { snapshot: { id: snapshotId } },
    );
    return {
      similarData: null,
      error:
        err instanceof Error ? err.message : 'Failed to load similar loadouts',
      similarityV2Enabled,
      mergedBuildReviewEnabled,
    };
  }
}

export function shouldRevalidate({
  actionResult,
  currentUrl,
  defaultShouldRevalidate,
  formMethod,
  nextUrl,
}: ShouldRevalidateFunctionArgs) {
  if (
    actionResult &&
    typeof actionResult === 'object' &&
    'ok' in actionResult &&
    actionResult.ok === false
  ) {
    return false;
  }
  if (
    !formMethod &&
    currentUrl.pathname === nextUrl.pathname &&
    currentUrl.searchParams.get(LOADOUT_COMPARE_PARAM) !==
      nextUrl.searchParams.get(LOADOUT_COMPARE_PARAM)
  ) {
    const current = new URLSearchParams(currentUrl.search);
    const next = new URLSearchParams(nextUrl.search);
    current.delete(LOADOUT_COMPARE_PARAM);
    next.delete(LOADOUT_COMPARE_PARAM);
    if (current.toString() === next.toString()) return false;
  }
  return defaultShouldRevalidate;
}

export function LoadoutSimilar({ loaderData, params }: Route.ComponentProps) {
  const { similarData, error, similarityV2Enabled, mergedBuildReviewEnabled } =
    loaderData;
  const { id, characterId } = params;
  const { profile, isOwner } = useOptionalProfileData() ?? {};
  const { snapshot, path } = useLoadoutData();

  const loadoutName = snapshot?.name || 'Loadout';
  const displayName = profile?.displayName;
  const pageTitle = displayName
    ? `${loadoutName} Similar Loadouts - ${displayName} | 1 Trick`
    : `${loadoutName} Similar Loadouts | 1 Trick`;
  const pageDescription = `Compare and merge similar loadouts into ${loadoutName} on 1 Trick.`;
  const canonicalUrl = path ? `${path}/similar` : '';
  const origin = path ? new URL(path).origin : 'https://d2onetrick.com';
  const ogImageUrl = snapshot?.id
    ? `${origin}/og/loadout/${snapshot.id}.png`
    : `${origin}/og-image.png`;

  const metaTags = (
    <>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:type" content="website" />
      {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
      <meta property="og:image" content={ogImageUrl} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={ogImageUrl} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
    </>
  );

  if (!isOwner) {
    return (
      <div className="flex flex-col gap-4">
        {metaTags}
        <Empty
          title="Owner Access Required"
          description="Only the owner of this profile can compare and merge similar loadouts."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {metaTags}

      <SimilarLoadoutsView
        key={similarData?.target?.id ?? 'empty'}
        initialData={similarData}
        initialError={error}
        showPageHeader={true}
        userId={id}
        characterId={characterId}
        similarityV2Enabled={similarityV2Enabled}
        mergedBuildReviewEnabled={mergedBuildReviewEnabled}
      />
    </div>
  );
}

export default LoadoutSimilar;
