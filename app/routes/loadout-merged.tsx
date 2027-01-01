import {
  Link,
  type ShouldRevalidateFunctionArgs,
  data,
  replace,
  useLoaderData,
  useRevalidator,
} from 'react-router';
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
import {
  type CharacterSnapshot,
  getMergedLoadouts,
  makePrimarySnapshot,
  restoreSnapshot,
} from '~/api';
import { Empty } from '~/components/empty';
import { MergedLoadoutSources } from '~/components/merged-loadout-sources';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/sonner';
import { TooltipProvider } from '~/components/ui/tooltip';
import { slimSnapshotForCard } from '~/hooks/use-loadout';
import { useLoadoutData } from '~/hooks/use-route-loaders';

import type { Route } from './+types/loadout-merged';

const privateHeaders = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };
const uncertainUpdate =
  'The update may already have applied. Refresh the merged group before trying again.';

export const headers: Route.HeadersFunction = () => privateHeaders;

export async function action({ params, request, context }: Route.ActionArgs) {
  optOutPublicCache(context);
  const { id: userId, characterId, snapshotId: primaryId } = params;
  const auth = isMergedBuildReviewEnabled() ? await getAuth(request) : null;
  if (!auth || auth.id !== userId) {
    return data(
      { ok: false as const, error: 'Merged loadouts are unavailable.' },
      { status: 404, headers: privateHeaders },
    );
  }

  const form = await request.formData();
  const operation = form.get('operation');
  const sourceId = form.get('sourceId');
  if (
    (operation !== 'restore' && operation !== 'make-primary') ||
    typeof sourceId !== 'string' ||
    !sourceId.trim() ||
    sourceId === primaryId
  ) {
    return data(
      { ok: false as const, error: 'Invalid loadout action.' },
      { status: 400, headers: privateHeaders },
    );
  }

  const log = getRequestLogger(context);
  log.set({
    action: operation,
    route: 'routes/loadout-merged',
    mergedBuilds: { userId, characterId, primaryId, sourceId },
  });
  const fallback =
    operation === 'restore'
      ? 'Unable to restore this loadout.'
      : 'Unable to make this loadout primary.';
  const refresh = 'Refresh the merged group before trying again.';
  try {
    const { data: source, response: sourceResponse } = await getCachedSnapshot(
      request,
      sourceId,
    );
    if (!source && sourceResponse?.status !== 404) {
      log.error('Failed to verify archived loadout', {
        mergedBuilds: { status: sourceResponse?.status },
      });
      return data(
        { ok: false as const, error: `${fallback} ${refresh}` },
        { status: 502, headers: privateHeaders },
      );
    }
    if (
      !source ||
      !snapshotBelongsToProfile(source, userId, characterId) ||
      source.mergedIntoId !== primaryId
    ) {
      return data(
        {
          ok: false as const,
          error: `This loadout is no longer available in this merged group. ${refresh}`,
        },
        { status: 409, headers: privateHeaders },
      );
    }

    const mutate =
      operation === 'restore' ? restoreSnapshot : makePrimarySnapshot;
    const {
      data: updated,
      error,
      response,
    } = await mutate({
      path: { snapshotId: sourceId },
      auth: auth.accessToken,
      headers: { 'X-User-ID': auth.id },
      signal: request.signal,
    }).catch(() => ({
      data: undefined,
      error: undefined,
      response: undefined,
    }));
    if (!updated) {
      const status = response?.status ?? 502;
      log.error(fallback, { mergedBuilds: { status } });
      const updateUncertain = status >= 500 || status < 400;
      const apiMessage = error?.message || fallback;
      const conflict = status === 409;
      const message = conflict ? `${apiMessage} ${refresh}` : apiMessage;
      return data(
        {
          ok: false as const,
          refreshRequired:
            updateUncertain || (conflict && operation === 'make-primary'),
          error: updateUncertain ? uncertainUpdate : message,
        },
        { status: status >= 400 ? status : 502, headers: privateHeaders },
      );
    }
    log.audit({
      action: `loadout.${operation}`,
      actor: { type: 'user', id: auth.id },
      target: { type: 'loadout', id: updated.id },
      outcome: 'success',
    });
    const path = `/profile/${encodeURIComponent(userId)}/c/${encodeURIComponent(characterId)}/loadouts/${encodeURIComponent(updated.id)}`;
    return data(
      { ok: true as const, operation, path, name: updated.name || 'Loadout' },
      { headers: privateHeaders },
    );
  } catch {
    log.error(fallback);
    return data(
      { ok: false as const, error: `${fallback} ${refresh}` },
      { status: 502, headers: privateHeaders },
    );
  }
}

export async function clientAction({ serverAction }: Route.ClientActionArgs) {
  try {
    const result = await serverAction();
    if (!result.ok) return result;
    if (result.operation === 'make-primary') {
      toast.success(`${result.name} is now primary`);
      return replace(`${result.path}/merged`);
    }
    toast.success(`${result.name} restored`, {
      action: (
        <Link to={result.path} className="underline">
          Open loadout
        </Link>
      ),
    });
    return result;
  } catch {
    return {
      ok: false as const,
      error: uncertainUpdate,
      refreshRequired: true,
    };
  }
}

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
    snapshot.mergedIntoId
  ) {
    throw notFound();
  }
  if (!snapshot.mergedFromIds?.length) {
    return data(
      {
        review: {
          primary: slimMergedSnapshot(snapshot),
          sources: [],
          totalBoundMatches: 0,
        },
      },
      { headers: privateHeaders },
    );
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
            totalBoundMatches: group?.totalBoundMatches ?? 0,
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

export function shouldRevalidate({
  actionResult,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return actionResult?.ok === false ? false : defaultShouldRevalidate;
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
            totalBoundMatches={review.totalBoundMatches}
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
