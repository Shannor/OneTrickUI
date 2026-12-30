import { useState } from 'react';
import {
  Link,
  data,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { isMergedBuildReviewEnabled } from '~/.server/merged-build-review';
import { type CharacterSnapshot, getMergedLoadouts } from '~/api';
import { Empty } from '~/components/empty';
import { MergedBuildGroup } from '~/components/merged-build-group';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';
import { slimSnapshotForCard } from '~/hooks/use-loadout';

import type { Route } from './+types/loadouts-merged';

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
  if (!isMergedBuildReviewEnabled()) {
    throw new Response('Not Found', { status: 404, headers: privateHeaders });
  }

  const { id: userId, characterId } = params;
  const auth = await getAuth(request);
  if (!auth || auth.id !== userId) {
    throw new Response('Not Found', { status: 404, headers: privateHeaders });
  }

  const log = getRequestLogger(context);
  log.set({
    route: 'routes/loadouts-merged',
    mergedBuilds: { userId, characterId },
  });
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
    throw new Response('Not Found', { status: 404, headers: privateHeaders });
  }

  const groups = result?.groups.map((group) => ({
    ...group,
    primary: slimMergedSnapshot(group.primary),
    sources: group.sources.map((source) => ({
      ...source,
      snapshot: slimMergedSnapshot(source.snapshot),
    })),
  }));
  return data({ groups }, { headers: privateHeaders });
}

export function MergedBuilds() {
  const { groups } = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();
  const [searchParams] = useSearchParams();
  const hasPostMergeActivity = Boolean(
    groups?.some((group) =>
      group.sources.some((source) => source.sourcePostMergeMatches > 0),
    ),
  );
  const autoShowAll = Boolean(groups?.length && !hasPostMergeActivity);
  const [showAll, setShowAll] = useState(
    () => searchParams.get('view') === 'all' || autoShowAll,
  );
  const visibleGroups = groups?.flatMap((group) => {
    const sources = showAll
      ? group.sources
      : group.sources.filter((source) => source.sourcePostMergeMatches > 0);
    return sources.length ? [{ ...group, sources }] : [];
  });

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <title>Merged Builds | 1 Trick</title>
      <meta
        name="description"
        content="Review your merged loadouts and compare their match activity since each merge."
      />
      <meta name="robots" content="noindex" />

      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <h1 className="text-3xl font-normal tracking-wide sm:text-4xl">
          Merged Builds
        </h1>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="../loadouts">Back to Loadouts</Link>
        </Button>
      </header>

      <p className="text-sm text-muted-foreground">
        {autoShowAll
          ? 'No archived sources have matches since tracking began — showing all merged builds.'
          : 'Post-merge activity includes matches played after tracking began.'}
      </p>

      {groups && visibleGroups && (
        <>
          <div
            role="group"
            aria-label="Filter merged builds"
            className="inline-flex w-fit flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary/40 p-1"
          >
            <button
              type="button"
              aria-pressed={showAll}
              onClick={() => setShowAll(true)}
              className={cn(
                'min-h-11 rounded-md px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0',
                showAll
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              All merged builds
            </button>
            <button
              type="button"
              aria-pressed={!showAll}
              onClick={() => setShowAll(false)}
              className={cn(
                'min-h-11 rounded-md px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0',
                !showAll
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Played since merge
            </button>
          </div>

          {visibleGroups.length > 0 &&
            visibleGroups.map((group, index) => (
              <MergedBuildGroup
                key={group.primary.id}
                group={group}
                defaultOpen={
                  visibleGroups.length === 1 ||
                  index === 0 ||
                  group.hasOutpacingSource
                }
              />
            ))}
          {visibleGroups.length === 0 && (groups.length === 0 || showAll) && (
            <Empty
              title="No merged builds"
              description="Merged loadouts for this character will appear here."
            />
          )}
          {visibleGroups.length === 0 && groups.length > 0 && !showAll && (
            <Empty
              title="No archived sources played since merge"
              description="Switch to All merged builds to review older or inactive merges."
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAll(true)}
                className="min-h-11"
              >
                Show all merged builds
              </Button>
            </Empty>
          )}
        </>
      )}
      {!visibleGroups && (
        <div role="alert">
          <Empty
            title="Unable to load merged builds"
            description="Try loading your merged builds again."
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
    </div>
  );
}

export { MergedBuilds as default };
