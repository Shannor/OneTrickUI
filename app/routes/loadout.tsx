import { format } from 'date-fns';
import type { AuditableLogger } from 'evlog';
import { Loader2 } from 'lucide-react';
import React, { Suspense } from 'react';
import {
  Await,
  Link,
  NavLink,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  data,
  isRouteErrorResponse,
  redirect,
  useLocation,
  useParams,
  useRouteLoaderData,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger, runWithForkedLogger } from '~/.server/logger';
import { isMergedBuildReviewEnabled } from '~/.server/merged-build-review';
import {
  getCachedSimilarSnapshots,
  getCachedSnapshot,
  getCachedSnapshotSessions,
  requestTargetsSessionsRoute,
  requestTargetsSimilarRoute,
  snapshotBelongsToProfile,
} from '~/.server/snapshots';
import { Empty } from '~/components/empty';
import { ErrorBoundaryContent } from '~/components/error-boundary-content';
import { LoadoutHeaderActions } from '~/components/loadout-header-actions';
import { LoadoutUpdateForm } from '~/components/loadout-update-form';
import { Button } from '~/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { buildDimLoadoutUrl } from '~/hooks/use-loadout';
import { useNavigationState, useProfileData } from '~/hooks/use-route-loaders';
import { buildLoadoutMetricsShareSearch } from '~/lib/metrics-url-filters';
import { cn } from '~/lib/utils';
import type { loader as sessionsLoader } from '~/routes/loadout-sessions';

import type { Route } from './+types/loadout';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { snapshotId, id, characterId } = params;
  log.set({
    route: 'routes/loadout',
    snapshot: { id: snapshotId, userId: id, characterId },
  });

  const sharablePath = `profile/${id}/c/${characterId}/loadouts/${snapshotId}`;
  const devOrigin = request
    ? new URL(request.url).origin
    : 'http://localhost:5173';
  const path =
    process.env.NODE_ENV === 'development'
      ? `${devOrigin}/${sharablePath}`
      : `https://d2onetrick.com/${sharablePath}`;

  const [auth, { data: snapshot, error, response }] = await Promise.all([
    request ? getAuth(request) : Promise.resolve(undefined),
    getCachedSnapshot(request, snapshotId),
  ]);
  const isOwner = Boolean(auth?.id && auth.id === id);

  if (response?.status === 404 || (!error && !snapshot)) {
    optOutPublicCache(context);
    log.set({ snapshot: { id: snapshotId, found: false } });
    throw data('Loadout Not Found', { status: 404, statusText: 'Not Found' });
  }

  if (error) {
    optOutPublicCache(context);
    log.error('Failed to fetch snapshot in loadout loader', {
      snapshot: { id: snapshotId, error },
    });
    return {
      snapshot: undefined,
      error: 'Failed to load loadout',
      path,
      similarCount: 0 as number | Promise<number>,
      sessionCount: 0 as number | Promise<number>,
      mergedCount: undefined,
    };
  }

  const targetsSimilarRoute = Boolean(
    request && requestTargetsSimilarRoute(request),
  );
  const targetsSessionsRoute = Boolean(
    request && requestTargetsSessionsRoute(request),
  );

  if (snapshot.mergedIntoId) {
    const mergedPath = `/profile/${id}/c/${characterId}/loadouts/${snapshot.mergedIntoId}`;
    return redirect(
      targetsSessionsRoute ? `${mergedPath}/sessions` : mergedPath,
    );
  }

  const fetchSimilarCount = async (
    targetLog: AuditableLogger,
  ): Promise<number> => {
    try {
      const res = await getCachedSimilarSnapshots(request, snapshotId);
      if (res.error) {
        targetLog.error(
          'Failed to fetch similar snapshots count in loadout loader',
          {
            snapshot: { id: snapshotId, error: res.error },
          },
        );
        return 0;
      }
      const count = res.data?.items?.length ?? 0;
      targetLog.set({
        snapshot: {
          id: snapshotId,
          userId: id,
          characterId,
          similarCount: count,
        },
      });
      return count;
    } catch (err) {
      targetLog.error(
        err instanceof Error
          ? err
          : 'Failed to fetch similar snapshots count in loadout loader',
        { snapshot: { id: snapshotId, userId: id, characterId } },
      );
      return 0;
    }
  };

  const fetchSessionCount = async (
    targetLog: AuditableLogger,
  ): Promise<number> => {
    try {
      const res = await getCachedSnapshotSessions(request, snapshotId);
      if (res.error) {
        targetLog.error(
          'Failed to fetch snapshot sessions count in loadout loader',
          {
            snapshot: { id: snapshotId, error: res.error },
          },
        );
        return 0;
      }
      const count = res.data?.items?.length ?? 0;
      targetLog.set({
        snapshot: {
          id: snapshotId,
          userId: id,
          characterId,
          sessionCount: count,
        },
      });
      return count;
    } catch (err) {
      targetLog.error(
        err instanceof Error
          ? err
          : 'Failed to fetch snapshot sessions count in loadout loader',
        { snapshot: { id: snapshotId, userId: id, characterId } },
      );
      return 0;
    }
  };

  let similarCount: number | Promise<number> = 0;
  if (isOwner) {
    similarCount = targetsSimilarRoute
      ? await fetchSimilarCount(log)
      : runWithForkedLogger(log, 'loadout.similar_count', fetchSimilarCount);
  }

  let sessionCount: number | Promise<number> = 0;
  if (snapshotBelongsToProfile(snapshot, id, characterId)) {
    sessionCount = targetsSessionsRoute
      ? await fetchSessionCount(log)
      : runWithForkedLogger(log, 'loadout.session_count', fetchSessionCount);
  }

  const mergedCount =
    isOwner &&
    isMergedBuildReviewEnabled() &&
    snapshotBelongsToProfile(snapshot, id, characterId)
      ? (snapshot.mergedFromIds?.length ?? 0)
      : 0;

  if (!auth) {
    markPublicCacheable(context);
  }

  return {
    snapshot,
    error: undefined,
    path,
    similarCount,
    sessionCount,
    ...(mergedCount > 0 ? { mergedCount } : {}),
  };
}

// Built-in React Router route module export that controls when this layout's loader re-runs on navigation
export function shouldRevalidate({
  currentParams,
  nextParams,
  formMethod,
  actionResult,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== 'GET') {
    if (
      actionResult &&
      typeof actionResult === 'object' &&
      'ok' in actionResult &&
      actionResult.ok === false
    ) {
      return false;
    }
    return defaultShouldRevalidate;
  }
  return currentParams.snapshotId !== nextParams.snapshotId;
}

function TabCountBadge({
  snapshotId,
  count,
}: {
  snapshotId?: string;
  count: number | Promise<number>;
}) {
  return (
    <Suspense key={snapshotId} fallback={null}>
      <Await resolve={count} errorElement={<></>}>
        {(resolvedCount) =>
          resolvedCount > 0 ? (
            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
              {resolvedCount}
            </span>
          ) : null
        }
      </Await>
    </Suspense>
  );
}

export function SimilarCountBadge({
  snapshotId,
  similarCount,
}: {
  snapshotId?: string;
  similarCount: number | Promise<number>;
}) {
  return <TabCountBadge snapshotId={snapshotId} count={similarCount} />;
}

export function SessionCountBadge({
  snapshotId,
  sessionCount,
}: {
  snapshotId?: string;
  sessionCount: number | Promise<number>;
}) {
  return <TabCountBadge snapshotId={snapshotId} count={sessionCount} />;
}

function resolveLoadoutTab(pathname: string): string {
  const tabPatterns = {
    metrics: /\/metrics\/?$/,
    sessions: /\/sessions\/?$/,
    similar: /\/similar\/?$/,
    merged: /\/loadouts\/[^/]+\/merged\/?$/,
    loadout: /.*/,
  };

  return (
    Object.entries(tabPatterns).find(([, pattern]) =>
      pattern.test(pathname),
    )?.[0] ?? 'loadout'
  );
}

function getLoadoutsReturnTo(
  state: unknown,
  expectedPath: string | undefined,
): string | undefined {
  if (
    !state ||
    typeof state !== 'object' ||
    !('loadoutsReturnTo' in state) ||
    !expectedPath
  ) {
    return undefined;
  }
  const value = state.loadoutsReturnTo;
  if (typeof value !== 'string') {
    return undefined;
  }
  return value.startsWith(`${expectedPath}?`) ? value : undefined;
}

const loadoutTabClassName = 'gap-1 px-1.5 text-xs sm:gap-1.5 sm:text-sm';

export function Loadout({ loaderData }: Route.ComponentProps) {
  const {
    snapshot,
    error,
    path,
    similarCount = 0,
    sessionCount = 0,
    mergedCount = 0,
  } = loaderData;
  const { profile, character, isOwner } = useProfileData();
  const showMergedTab = isOwner && mergedCount > 0;
  const { id, characterId } = useParams();
  const sessionsData =
    useRouteLoaderData<typeof sessionsLoader>('loadout-sessions');
  const location = useLocation();
  const { isSubTab: isSwitchingTab, nextLocation } = useNavigationState();

  const currentTab = React.useMemo(
    () => resolveLoadoutTab(location.pathname),
    [location.pathname],
  );
  const displayedSessionCount =
    currentTab === 'sessions' && sessionsData && !sessionsData.error
      ? sessionsData.items.length
      : sessionCount;
  const dimLoadoutUrl = React.useMemo(
    () =>
      buildDimLoadoutUrl({
        snapshot,
        characterClass: character?.class,
        isOwner,
      }),
    [snapshot, character?.class, isOwner],
  );
  const pendingTab =
    isSwitchingTab && nextLocation
      ? resolveLoadoutTab(nextLocation.pathname)
      : null;
  const shareUrl = React.useMemo(() => {
    if (currentTab !== 'metrics') {
      return path;
    }
    const metricsSearch = buildLoadoutMetricsShareSearch(
      new URLSearchParams(location.search),
    );
    return `${path}/metrics${metricsSearch}`;
  }, [currentTab, location.search, path]);
  const loadoutsPath =
    id && characterId ? `/profile/${id}/c/${characterId}/loadouts` : undefined;
  const loadoutsReturnTo = getLoadoutsReturnTo(location.state, loadoutsPath);
  const tabNavigationState = loadoutsReturnTo
    ? { loadoutsReturnTo }
    : undefined;

  if (!snapshot || error) {
    return (
      <div className="flex flex-col gap-4">
        <title>Unable to Load Loadout | 1 Trick</title>
        <meta
          name="description"
          content="We couldn't load this loadout snapshot on 1 Trick."
        />
        <Empty
          title="Unable to Load Loadout"
          description="We couldn't load this loadout snapshot. Please try again later."
        >
          <Button asChild variant="outline">
            <Link to={`/profile/${id}/c/${characterId}/loadouts`}>
              Back to Loadouts
            </Link>
          </Button>
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex w-full flex-col gap-4">
        <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Created on {format(new Date(snapshot.createdAt), 'MMMM d, yyyy')}
          </p>
          <LoadoutHeaderActions
            snapshotId={snapshot.id}
            snapshotName={snapshot.name}
            compareSnapshot={snapshot}
            characterId={characterId}
            userId={profile?.id}
            redirectTo={loadoutsReturnTo}
            shareUrl={shareUrl}
            loadout={snapshot.loadout}
            dimLoadoutUrl={dimLoadoutUrl}
          />
        </div>

        {isOwner ? (
          <LoadoutUpdateForm
            key={snapshot.id}
            snapshotId={snapshot.id}
            defaultName={snapshot.name}
            defaultDescription={snapshot.description}
          />
        ) : (
          <div className="flex w-full flex-col gap-2">
            <h2 className="font-sans text-2xl font-bold tracking-tight md:text-3xl">
              {snapshot.name ?? ''}
            </h2>
            {snapshot.description && (
              <p className="whitespace-pre-line text-sm text-muted-foreground sm:text-base">
                {snapshot.description}
              </p>
            )}
          </div>
        )}
      </div>
      <Tabs value={currentTab}>
        <TabsList
          className={cn(
            'max-w-full justify-start overflow-x-auto [scrollbar-width:none] sm:justify-center [&::-webkit-scrollbar]:hidden',
            showMergedTab && 'flex-wrap',
          )}
        >
          <TabsTrigger value="loadout" className={loadoutTabClassName} asChild>
            <NavLink to="." end state={tabNavigationState} prefetch="intent">
              <span>Loadout</span>
              {pendingTab === 'loadout' && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
            </NavLink>
          </TabsTrigger>
          <TabsTrigger value="metrics" className={loadoutTabClassName} asChild>
            <NavLink to="metrics" state={tabNavigationState} prefetch="intent">
              <span>Metrics</span>
              {pendingTab === 'metrics' && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
            </NavLink>
          </TabsTrigger>
          <TabsTrigger value="sessions" className={loadoutTabClassName} asChild>
            <NavLink to="sessions" state={tabNavigationState} prefetch="intent">
              <span>Sessions</span>
              {pendingTab === 'sessions' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <SessionCountBadge
                  key={snapshot.id}
                  snapshotId={snapshot.id}
                  sessionCount={displayedSessionCount}
                />
              )}
            </NavLink>
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger
              value="similar"
              className={loadoutTabClassName}
              asChild
            >
              <NavLink
                to="similar"
                state={tabNavigationState}
                prefetch="intent"
              >
                <span>Similar</span>
                {pendingTab === 'similar' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <SimilarCountBadge
                    key={snapshot.id}
                    snapshotId={snapshot.id}
                    similarCount={similarCount}
                  />
                )}
              </NavLink>
            </TabsTrigger>
          )}
          {showMergedTab && (
            <TabsTrigger value="merged" className={loadoutTabClassName} asChild>
              <NavLink to="merged" state={tabNavigationState}>
                <span>Merged</span>
                {pendingTab === 'merged' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <TabCountBadge snapshotId={snapshot.id} count={mergedCount} />
                )}
              </NavLink>
            </TabsTrigger>
          )}
        </TabsList>
      </Tabs>
      {pendingTab === 'merged' ? (
        <div
          role="status"
          className="flex items-center gap-2 py-4 text-sm text-muted-foreground"
        >
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          Loading archived sources…
        </div>
      ) : (
        <div
          aria-busy={isSwitchingTab}
          className={cn(
            'transition-opacity duration-150',
            isSwitchingTab && 'opacity-60',
          )}
        >
          <Outlet />
        </div>
      )}
    </div>
  );
}

export default Loadout;

export function ErrorBoundary({ error, params }: Route.ErrorBoundaryProps) {
  if (!isRouteErrorResponse(error) || error.status !== 404) {
    return <ErrorBoundaryContent error={error} />;
  }

  const { id, characterId } = params;
  const description = 'This loadout is no longer available.';

  return (
    <>
      <title>Loadout Not Found | 1 Trick</title>
      <meta name="description" content={description} />
      <Empty title="Loadout Not Found" description={description}>
        <Button asChild variant="outline">
          <Link to={`/profile/${id}/c/${characterId}/loadouts`}>
            Back to Loadouts
          </Link>
        </Button>
      </Empty>
    </>
  );
}
