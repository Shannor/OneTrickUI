import { data, useLoaderData, useRevalidator } from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { isMergedBuildReviewEnabled } from '~/.server/merged-build-review';
import {
  getCachedSnapshot,
  snapshotBelongsToProfile,
} from '~/.server/snapshots';
import { type CharacterSnapshot, getMergedLoadouts } from '~/api';
import { Empty } from '~/components/empty';
import { MergedLoadoutSources } from '~/components/merged-loadout-sources';
import { Button } from '~/components/ui/button';
import { TooltipProvider } from '~/components/ui/tooltip';
import { slimSnapshotForCard } from '~/hooks/use-loadout';
import { useLoadoutData } from '~/hooks/use-route-loaders';

import type { Route } from './+types/loadout-merged';

const privateHeaders = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };

export const headers: Route.HeadersFunction = () => privateHeaders;

function slimMergedSnapshot(snapshot: CharacterSnapshot) {
  // Legacy item properties can carry the roll IDs used in comparison notes.
  if (
    Object.values(snapshot.loadout ?? {}).some(
      (item) => item && 'itemProperties' in item,
    )
  ) {
    return snapshot;
  }
  return slimSnapshotForCard(snapshot);
}

export async function loader({ params, request, context }: Route.LoaderArgs) {
  optOutPublicCache(context);
  const notFound = () =>
    new Response('Not Found', { status: 404, headers: privateHeaders });
  if (!isMergedBuildReviewEnabled()) {
    throw notFound();
  }

  const { id: userId, characterId, snapshotId } = params;
  const auth = await getAuth(request);
  if (!auth || auth.id !== userId) {
    throw notFound();
  }

  const {
    data: snapshot,
    error: snapshotError,
    response: snapshotResponse,
  } = await getCachedSnapshot(request, snapshotId);
  const log = getRequestLogger(context);
  log.set({
    route: 'routes/loadout-merged',
    mergedBuilds: { userId, characterId, snapshotId },
  });
  if (!snapshot) {
    if (snapshotError && snapshotResponse?.status !== 404) {
      log.error('Failed to fetch primary snapshot for merged loadouts', {
        mergedBuilds: { status: snapshotResponse?.status },
      });
      return data({ review: undefined }, { headers: privateHeaders });
    }
    throw notFound();
  }
  if (
    !snapshotBelongsToProfile(snapshot, userId, characterId) ||
    !snapshot.mergedFromIds?.length ||
    snapshot.mergedIntoId
  ) {
    throw notFound();
  }
  const { data: result, response } = await getMergedLoadouts({
    path: { userId, characterId },
    auth: auth.accessToken,
    signal: request.signal,
  }).catch(() => ({ data: undefined, response: undefined }));

  if (!result && !request.signal.aborted) {
    log.error('Failed to fetch merged loadouts', {
      mergedBuilds: { status: response?.status },
    });
  }

  if (response?.status === 404) {
    throw notFound();
  }

  const group = result?.groups.find(({ primary }) => primary.id === snapshotId);
  return data(
    {
      review: result
        ? {
            primary: slimMergedSnapshot(group?.primary ?? snapshot),
            sources: (group?.sources ?? []).map((source) => ({
              ...source,
              snapshot: slimMergedSnapshot(source.snapshot),
            })),
          }
        : undefined,
    },
    { headers: privateHeaders },
  );
}

export function LoadoutMerged() {
  const { review } = useLoaderData<typeof loader>();
  const { snapshot } = useLoadoutData();
  const revalidator = useRevalidator();

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <title>{`Merged Sources for ${snapshot?.name || 'Loadout'} | 1 Trick`}</title>
      <meta
        name="description"
        content="Compare archived loadouts with the primary loadout and review match activity since each merge."
      />
      <meta name="robots" content="noindex" />

      <h2 className="text-lg font-semibold">Archived Sources</h2>

      {review && review.sources.length > 0 && (
        <TooltipProvider>
          <MergedLoadoutSources
            key={review.primary.id}
            primary={review.primary}
            sources={review.sources}
          />
        </TooltipProvider>
      )}
      {review?.sources.length === 0 && (
        <Empty
          title="No archived sources"
          description="Merged sources for this loadout will appear here."
        />
      )}
      {!review && (
        <div role="alert">
          <Empty
            title="Unable to load archived sources"
            description="Try loading the archived sources again."
          >
            <Button
              type="button"
              variant="outline"
              onClick={() => void revalidator.revalidate()}
              disabled={revalidator.state !== 'idle'}
              className="min-h-11"
            >
              {revalidator.state === 'idle' ? 'Try again' : 'Retrying…'}
            </Button>
          </Empty>
        </div>
      )}
    </section>
  );
}

export { LoadoutMerged as default };
