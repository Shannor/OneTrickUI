import { ExternalLink, GitMerge } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link, useFetcher, useLocation } from 'react-router';
import { getAuth } from '~/.server/auth';
import { optOutPublicCache } from '~/.server/cache-control';
import { isGlobalLoadoutCompareEnabled } from '~/.server/global-loadout-compare';
import { snapshotBelongsToProfile } from '~/.server/snapshots';
import type { loader as mergePreviewLoader } from '~/actions/merge-loadout';
import { getSnapshot } from '~/api';
import { CondensedLoadout } from '~/components/condensed-loadout';
import { Empty } from '~/components/empty';
import { LoadoutCompareToggle } from '~/components/loadout-compare-toggle';
import { MergeLoadoutDialog } from '~/components/merge-loadout-dialog';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/sonner';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import { useProfileData, useSessionData } from '~/hooks/use-route-loaders';
import type { ComparedBuild } from '~/lib/global-loadout-compare';
import { buildSessionOgImageUrl } from '~/lib/og-url';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';
import { getSessionLoadoutCompatibilityKey } from '~/lib/session-loadout';

import type { Route } from './+types/session-loadouts';

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const selection = parseLoadoutSelection(
    new URL(request.url).searchParams.get(LOADOUT_COMPARE_PARAM),
  );
  if (selection.length === 0 || !isGlobalLoadoutCompareEnabled()) {
    return { compareSelection: undefined };
  }

  optOutPublicCache(context);
  const { id: userId, characterId } = params;
  const auth = await getAuth(request);
  if (auth?.id !== userId) return { compareSelection: [] };

  const snapshots = await Promise.all(
    selection.map((snapshotId) =>
      getSnapshot({ path: { snapshotId }, signal: request.signal }).catch(
        () => undefined,
      ),
    ),
  );

  return {
    compareSelection: snapshots.flatMap((result, index) => {
      const snapshot = result?.data;
      return snapshot &&
        snapshot.id === selection[index] &&
        !snapshot.mergedIntoId &&
        snapshotBelongsToProfile(snapshot, userId, characterId)
        ? [{ id: snapshot.id, name: snapshot.name }]
        : [];
    }),
  };
}

export function SessionLoadouts({ params }: Route.ComponentProps) {
  const { loadouts, matches, session, path } = useSessionData();
  const { profile, isOwner, auth } = useProfileData();
  const tray = useLoadoutCompareTray();
  const canCompare =
    isOwner &&
    tray &&
    session &&
    session.userId === auth?.id &&
    session.characterId === params.characterId;
  const { pathname } = useLocation();
  const compareCheck = useFetcher<typeof loader>();
  const pendingCompare = useRef<{ id: string; pathname: string }>(undefined);
  const checkingCompare = compareCheck.state !== 'idle';

  function checkCompare(snapshotId: string) {
    if (pendingCompare.current) return;
    pendingCompare.current = { id: snapshotId, pathname };
    const query = new URLSearchParams({ [LOADOUT_COMPARE_PARAM]: snapshotId });
    void compareCheck.load(`${pathname}?${query}`);
  }

  const addCheckedBuild = useEffectEvent(
    (requestPath: string, build?: ComparedBuild) => {
      if (!canCompare || !tray || requestPath !== pathname) return;
      if (!build) {
        toast.error('This loadout is unavailable for comparison.');
        return;
      }
      if (!tray.builds.some(({ id }) => id === build.id)) {
        tray.toggle(build);
      }
    },
  );

  useEffect(() => {
    const pending = pendingCompare.current;
    if (!pending || checkingCompare || !compareCheck.data) return;

    pendingCompare.current = undefined;
    compareCheck.reset();
    const build = compareCheck.data.compareSelection?.find(
      ({ id }) => id === pending.id,
    );
    addCheckedBuild(pending.pathname, build);
  }, [checkingCompare, compareCheck]);

  const sessionName = session?.name || 'Session';
  const displayName = profile?.displayName;
  const sessionNameText = session?.name ? ` ${session.name}` : '';

  const pageTitle = displayName
    ? `${sessionName} - ${displayName} Loadouts | 1 Trick`
    : `${sessionName} Loadouts | 1 Trick`;

  const pageDescription =
    session?.description ||
    `Inspect loadouts used in ${displayName ?? 'player'}'s session${sessionNameText} on 1 Trick.`;

  const canonicalUrl = path ? `${path}/loadouts` : '';
  const origin = path ? new URL(path).origin : 'https://d2onetrick.com';
  const ogImageUrl = buildSessionOgImageUrl(origin, session, matches?.length);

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

  const allLoadouts = useMemo(
    () =>
      Object.values(loadouts ?? {}).filter(
        (loadout) =>
          !loadout.characterId || loadout.characterId === params.characterId,
      ),
    [loadouts, params.characterId],
  );
  const compatibility = useMemo(() => {
    const keys = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const loadout of allLoadouts) {
      const key = getSessionLoadoutCompatibilityKey(loadout);
      if (!key) continue;
      keys.set(loadout.id, key);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return { keys, counts };
  }, [allLoadouts]);

  const mergePreview = useFetcher<typeof mergePreviewLoader>();
  const [selectedId, setSelectedId] = useState<string>();
  const loadingMerge = mergePreview.state !== 'idle';
  const mergeData =
    selectedId && mergePreview.data?.baseSnapshot?.id === selectedId
      ? mergePreview.data
      : undefined;
  const mergeUnavailable =
    selectedId && !loadingMerge && !mergeData?.availableSnapshots.length;

  if (allLoadouts.length === 0) {
    return (
      <>
        {metaTags}
        <Empty
          title="Get in the Crucible!"
          description="Play some games so we can get new information!"
        />
      </>
    );
  }

  return (
    <div className="w-full">
      {metaTags}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {allLoadouts.map((loadout) => {
          const key = compatibility.keys.get(loadout.id);
          const hasCandidates =
            key !== undefined && (compatibility.counts.get(key) ?? 0) > 1;
          return (
            <div
              key={loadout.id}
              className="flex flex-col gap-3.5 rounded-xl border bg-card p-4 sm:p-5"
            >
              <div className="flex flex-col gap-2.5 border-b border-border/50 pb-3">
                <Link
                  to={`/profile/${params?.id}/c/${params.characterId}/loadouts/${loadout.id}`}
                  className="group flex min-h-11 touch-manipulation items-center justify-between gap-2 rounded-lg px-1 py-1 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <h3 className="truncate text-lg font-bold tracking-tight group-hover:underline sm:text-xl">
                    {loadout.name || 'Loadout'}
                  </h3>
                  <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                </Link>
                {isOwner && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!hasCandidates || loadingMerge || checkingCompare}
                    onClick={() => {
                      setSelectedId(loadout.id);
                      const query = new URLSearchParams({
                        sessionId: params.sessionId,
                        baseSnapshotId: loadout.id,
                      });
                      void mergePreview.load(`/action/merge-loadout?${query}`);
                    }}
                    className="min-h-11 w-full touch-manipulation justify-center gap-1.5 text-sm sm:min-h-9"
                  >
                    <GitMerge className="h-4 w-4 shrink-0" />
                    <span>
                      {loadingMerge && selectedId === loadout.id
                        ? 'Loading Loadouts…'
                        : 'Merge Into This Loadout'}
                    </span>
                  </Button>
                )}
                {canCompare && (
                  <LoadoutCompareToggle
                    disabled={checkingCompare}
                    onAdd={checkCompare}
                    snapshot={{
                      id: loadout.id,
                      name: loadout.name,
                      userId: session.userId,
                      characterId: session.characterId,
                    }}
                  />
                )}
              </div>
              {mergeUnavailable && selectedId === loadout.id && (
                <p role="status" className="text-sm text-muted-foreground">
                  Couldn’t load compatible loadouts. Try again.
                </p>
              )}
              <CondensedLoadout loadout={loadout} />
            </div>
          );
        })}
      </div>
      {isOwner && (
        <MergeLoadoutDialog
          isOpen={Boolean(mergeData?.availableSnapshots.length)}
          onOpenChange={(open) => {
            if (open) return;
            setSelectedId(undefined);
            mergePreview.reset();
          }}
          baseSnapshot={mergeData?.baseSnapshot ?? null}
          availableSnapshots={mergeData?.availableSnapshots ?? []}
          gearComparisons={mergeData?.gearComparisons}
          compareCharacterId={canCompare ? session.characterId : undefined}
          mergedBuildReviewEnabled={mergeData?.mergedBuildReviewEnabled}
        />
      )}
    </div>
  );
}

export default SessionLoadouts;
