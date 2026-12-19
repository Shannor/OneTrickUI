import { HistoryIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  getCachedSnapshot,
  getCachedSnapshotSessions,
  snapshotBelongsToProfile,
} from '~/.server/snapshots';
import type { LoadoutSessionStats, Session } from '~/api';
import { Empty } from '~/components/empty';
import { SessionCard } from '~/components/session-card';
import { Button } from '~/components/ui/button';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  useLoadoutData,
  useOptionalProfileData,
} from '~/hooks/use-route-loaders';
import { getKdColorClass } from '~/lib/semantic-colors';
import { isSessionStillChanging } from '~/lib/session-status';
import { cn } from '~/lib/utils';

import type { Route } from './+types/loadout-sessions';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { id: userId, characterId, snapshotId } = params;
  log.set({
    route: 'routes/loadout-sessions',
    snapshot: { id: snapshotId, userId, characterId },
  });

  try {
    const [snapshotRes, sessionsRes] = await Promise.all([
      getCachedSnapshot(request, snapshotId),
      getCachedSnapshotSessions(request, snapshotId),
    ]);

    if (snapshotRes.error) {
      optOutPublicCache(context);
      log.error('Failed to fetch snapshot in loadout sessions loader', {
        snapshot: {
          id: snapshotId,
          userId,
          characterId,
          error: snapshotRes.error,
        },
      });
      return {
        items: [] as Session[],
        loadoutStats: {} as Record<string, LoadoutSessionStats>,
        error: 'Failed to load loadout sessions',
      };
    }

    const snapshot = snapshotRes.data;
    if (!snapshot || !snapshotBelongsToProfile(snapshot, userId, characterId)) {
      optOutPublicCache(context);
      log.set({
        snapshot: {
          id: snapshotId,
          userId,
          characterId,
          ownershipMismatch: true,
        },
      });
      throw new Response('Loadout Not Found', { status: 404 });
    }

    if (snapshot.mergedIntoId) {
      optOutPublicCache(context);
      return {
        items: [] as Session[],
        loadoutStats: {} as Record<string, LoadoutSessionStats>,
        error: null,
      };
    }

    const { data, error } = sessionsRes;

    if (error || !data) {
      optOutPublicCache(context);
      log.error('Failed to fetch snapshot sessions in loader', {
        snapshot: { id: snapshotId, userId, characterId, error },
      });
      return {
        items: [] as Session[],
        loadoutStats: {} as Record<string, LoadoutSessionStats>,
        error:
          (error as { message?: string })?.message ||
          'Failed to load loadout sessions',
      };
    }

    const items = data.items ?? [];
    const loadoutStats = data.loadoutStats ?? {};

    log.set({
      snapshot: {
        id: snapshotId,
        userId,
        characterId,
        sessionCount: items.length,
      },
    });

    if (items.some(isSessionStillChanging)) {
      optOutPublicCache(context);
    } else {
      markPublicCacheable(context);
    }

    return {
      items,
      loadoutStats,
      error: null,
    };
  } catch (err) {
    if (err instanceof Response) {
      throw err;
    }
    optOutPublicCache(context);
    log.error(
      err instanceof Error
        ? err
        : 'Failed to fetch snapshot sessions in loader',
      { snapshot: { id: snapshotId, userId, characterId } },
    );
    return {
      items: [] as Session[],
      loadoutStats: {} as Record<string, LoadoutSessionStats>,
      error:
        err instanceof Error ? err.message : 'Failed to load loadout sessions',
    };
  }
}

export function formatLoadoutSessionUsage(
  matchesPlayed: number,
  totalMatches?: number,
): string {
  if (
    totalMatches != null &&
    totalMatches > 0 &&
    totalMatches >= matchesPlayed
  ) {
    return `Used in ${matchesPlayed} of ${totalMatches} ${totalMatches === 1 ? 'match' : 'matches'}`;
  }
  return `Used in ${matchesPlayed} ${matchesPlayed === 1 ? 'match' : 'matches'}`;
}

export function LoadoutSessionUsageContext({
  stats,
  session,
}: {
  stats: LoadoutSessionStats;
  session: Session;
}) {
  const totalMatches =
    session.summary?.totalMatches ?? session.aggregateIds?.length;
  const hasRecord = stats.wins + stats.losses > 0;

  return (
    <div
      data-testid={`loadout-session-stats-${session.id}`}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-border/50 pb-3.5 text-xs sm:text-sm"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-primary">
          <HistoryIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>This Loadout</span>
        </span>
        <span className="text-muted-foreground">·</span>
        <span className="font-medium tabular-nums text-foreground">
          {formatLoadoutSessionUsage(stats.matchesPlayed, totalMatches)}
        </span>
      </div>

      <div className="flex items-center gap-x-3 gap-y-1 tabular-nums">
        {hasRecord && <WinLossRecord wins={stats.wins} losses={stats.losses} />}
        <span className={cn('font-semibold', getKdColorClass(stats.kdRatio))}>
          {stats.kdRatio.toFixed(2)} K/D
        </span>
      </div>
    </div>
  );
}

export function LoadoutSessions({ loaderData, params }: Route.ComponentProps) {
  const { items, loadoutStats, error } = loaderData;
  const { id, characterId } = params;
  const navigate = useNavigate();
  const { profile } = useOptionalProfileData() ?? {};
  const { snapshot, path } = useLoadoutData();

  const loadoutName = snapshot?.name || 'Loadout';
  const displayName = profile?.displayName;
  const pageTitle = displayName
    ? `${loadoutName} Sessions - ${displayName} | 1 Trick`
    : `${loadoutName} Sessions | 1 Trick`;
  const pageDescription = `View tracked sessions where ${displayName ? `${displayName} used ` : ''}${loadoutName} on 1 Trick.`;
  const canonicalUrl = path ? `${path}/sessions` : '';
  const origin = path ? new URL(path).origin : 'https://d2onetrick.com';
  const ogImageUrl = snapshot?.id
    ? `${origin}/og/loadout/${snapshot.id}.png`
    : `${origin}/og-image.png`;
  const sessionsHref = `/profile/${id}/c/${characterId}/sessions`;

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

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        {metaTags}
        <Empty title="Unable to Load Sessions" description={error}>
          <Button asChild variant="outline">
            <Link to={sessionsHref}>View Sessions</Link>
          </Button>
        </Empty>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {metaTags}
        <Empty
          title="No Tracked Sessions Yet"
          description="Matches played with this loadout were recorded outside a tracked session, or haven't been played in one yet."
        >
          <Button asChild variant="outline">
            <Link to={sessionsHref}>View Sessions</Link>
          </Button>
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {metaTags}
      {items.map((session) => {
        const stats = loadoutStats[session.id];
        return (
          <SessionCard
            key={session.id}
            session={session}
            onClick={() => navigate(`${sessionsHref}/${session.id}`)}
            context={
              stats ? (
                <LoadoutSessionUsageContext stats={stats} session={session} />
              ) : undefined
            }
          />
        );
      })}
    </div>
  );
}

export default LoadoutSessions;
