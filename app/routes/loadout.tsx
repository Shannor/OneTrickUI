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
  redirect,
  useLocation,
  useParams,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger, runWithForkedLogger } from '~/.server/logger';
import {
  getCachedSimilarSnapshots,
  requestTargetsSimilarRoute,
} from '~/.server/snapshots';
import { getSnapshot } from '~/api';
import { Empty } from '~/components/empty';
import { LoadoutHeaderActions } from '~/components/loadout-header-actions';
import { LoadoutUpdateForm } from '~/components/loadout-update-form';
import { Button } from '~/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { buildDimLoadoutUrl } from '~/hooks/use-loadout';
import { useNavigationState, useProfileData } from '~/hooks/use-route-loaders';
import {
  SESSION_ID_PARAM,
  buildSessionLoadoutSearch,
} from '~/lib/query-params';
import { cn } from '~/lib/utils';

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

  const [auth, { data: snapshot, error }] = await Promise.all([
    request ? getAuth(request) : Promise.resolve(undefined),
    getSnapshot({
      path: { snapshotId },
    }),
  ]);
  const isOwner = Boolean(auth?.id && auth.id === id);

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
    };
  }
  if (!snapshot) {
    optOutPublicCache(context);
    log.set({ snapshot: { id: snapshotId, found: false } });
    return {
      snapshot: undefined,
      error: 'Loadout Not Found',
      path,
      similarCount: 0 as number | Promise<number>,
    };
  }

  if (snapshot.mergedIntoId) {
    const sessionId = request
      ? new URL(request.url).searchParams.get(SESSION_ID_PARAM)
      : null;
    return redirect(
      `/profile/${id}/c/${characterId}/loadouts/${snapshot.mergedIntoId}${buildSessionLoadoutSearch(sessionId)}`,
    );
  }

  const targetsSimilarRoute = Boolean(
    request && requestTargetsSimilarRoute(request),
  );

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

  const similarCount: number | Promise<number> = isOwner
    ? targetsSimilarRoute
      ? await fetchSimilarCount(log)
      : runWithForkedLogger(log, 'loadout.similar_count', fetchSimilarCount)
    : 0;

  if (!auth) {
    markPublicCacheable(context);
  }

  return {
    snapshot,
    error: undefined,
    path,
    similarCount,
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

export function SimilarCountBadge({
  snapshotId,
  similarCount,
}: {
  snapshotId?: string;
  similarCount: number | Promise<number>;
}) {
  return (
    <Suspense key={snapshotId} fallback={null}>
      <Await resolve={similarCount} errorElement={<></>}>
        {(count) =>
          count > 0 ? (
            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
              {count}
            </span>
          ) : null
        }
      </Await>
    </Suspense>
  );
}

function resolveLoadoutTab(pathname: string): string {
  const tabPatterns = {
    metrics: /\/metrics\/?$/,
    similar: /\/similar\/?$/,
    loadout: /.*/,
  };

  return (
    Object.entries(tabPatterns).find(([, pattern]) =>
      pattern.test(pathname),
    )?.[0] ?? 'loadout'
  );
}

export function Loadout({ loaderData }: Route.ComponentProps) {
  const { snapshot, error, path, similarCount = 0 } = loaderData;
  const { profile, character, type } = useProfileData();
  const { id, characterId } = useParams();
  const isOwner = type === 'owner';
  const location = useLocation();
  const sessionSearch = buildSessionLoadoutSearch(
    new URLSearchParams(location.search).get(SESSION_ID_PARAM),
  );
  const { isSubTab: isSwitchingTab, nextLocation } = useNavigationState();

  const currentTab = React.useMemo(
    () => resolveLoadoutTab(location.pathname),
    [location.pathname],
  );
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

  if (!snapshot || error) {
    return (
      <div className="flex flex-col gap-4">
        <title>Loadout Not Found | 1 Trick</title>
        <meta
          name="description"
          content="We couldn't load this loadout snapshot on 1 Trick."
        />
        <Empty
          title="No Loadout Found"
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
            isOwner={isOwner}
            snapshotId={snapshot.id}
            snapshotName={snapshot.name}
            characterId={characterId}
            userId={profile?.id}
            shareUrl={path}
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
        <TabsList>
          <TabsTrigger value="loadout" asChild>
            <NavLink
              to={`.${sessionSearch}`}
              end
              prefetch="intent"
              className="flex items-center gap-1.5"
            >
              <span>Loadout</span>
              {pendingTab === 'loadout' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
            </NavLink>
          </TabsTrigger>
          <TabsTrigger value="metrics" asChild>
            <NavLink
              to={`metrics${sessionSearch}`}
              prefetch="intent"
              className="flex items-center gap-1.5"
            >
              <span>Metrics</span>
              {pendingTab === 'metrics' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
            </NavLink>
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger value="similar" asChild>
              <NavLink
                to={`similar${sessionSearch}`}
                prefetch="intent"
                className="flex items-center gap-1.5"
              >
                <span>Similar</span>
                {pendingTab === 'similar' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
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
        </TabsList>
      </Tabs>
      <div
        aria-busy={isSwitchingTab}
        className={cn(
          'transition-opacity duration-150',
          isSwitchingTab && 'opacity-60',
        )}
      >
        <Outlet />
      </div>
    </div>
  );
}

export default Loadout;
