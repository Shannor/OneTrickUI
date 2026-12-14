import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type GameMode,
  type SessionDetailResponse,
  type SessionLoadoutWeapon,
  type SessionMatch,
  type TelemetryMatch,
  getCharacterTelemetry,
  getSessionDetail,
} from '~/api';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { MetricsTrendPanel } from '~/charts/metrics-trend';
import { Empty } from '~/components/empty';
import { MetricsFilterBar } from '~/components/metrics-filter-bar';
import {
  SessionKillShare,
  SessionLoadoutWeapons,
} from '~/components/session-kill-share';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';
import { TelemetryTruncationNotice } from '~/components/telemetry-truncation-notice';
import {
  useLoadoutData,
  useOptionalProfileData,
} from '~/hooks/use-route-loaders';
import {
  type CustomTimeWindow,
  type TimeWindow,
  generateMapTelemetry,
  generateMatchSeries,
  timeWindowToCustom,
} from '~/lib/metrics';
import { SESSION_ID_PARAM } from '~/lib/query-params';
import { getSessionMatchKillBreakdown } from '~/lib/session-kill-share';

import type { Route } from './+types/loadout-metrics';

interface LoadoutMetricsData {
  matches: TelemetryMatch[];
  totalCount: number;
  truncated: boolean;
  error?: string;
  sessionLoadout?: {
    id: string;
    name?: string;
    weapons: SessionLoadoutWeapon[];
    weaponMetadata: SessionDetailResponse['weaponMetadata'];
    matches: Pick<
      SessionMatch,
      | 'activityId'
      | 'period'
      | 'hasPerformance'
      | 'kills'
      | 'weaponKills'
      | 'precisionKills'
    >[];
  };
}

export async function loader({
  request,
  params,
  context,
}: Route.LoaderArgs): Promise<LoadoutMetricsData> {
  const log = getRequestLogger(context);
  const { id: userId, characterId, snapshotId } = params;
  const sessionId = new URL(request.url).searchParams.get(SESSION_ID_PARAM);
  log.set({
    route: 'routes/loadout-metrics',
    snapshot: { id: snapshotId, userId, characterId },
  });

  try {
    const [{ data, error }, sessionDetail] = await Promise.all([
      getCharacterTelemetry({
        path: { userId, characterId },
        query: { snapshotId },
      }),
      sessionId
        ? getSessionDetail({ path: { sessionId } }).then(
            ({ data }) => data,
            () => undefined,
          )
        : undefined,
    ]);

    if (error) {
      optOutPublicCache(context);
      log.error('Failed to fetch loadout telemetry', {
        snapshot: { id: snapshotId, userId, characterId, error },
      });
      return {
        matches: [],
        totalCount: 0,
        truncated: false,
        error: 'Failed to load loadout metrics',
      };
    }

    const matches = data?.matches ?? [];
    const totalCount = data?.totalCount ?? matches.length;
    const truncated = Boolean(data?.truncated);

    log.set({
      snapshot: {
        id: snapshotId,
        userId,
        characterId,
        matchCount: matches.length,
        totalCount,
        truncated,
      },
    });

    const loadout =
      sessionDetail?.session.userId === userId &&
      sessionDetail.session.characterId === characterId
        ? sessionDetail.loadouts[snapshotId]
        : undefined;
    const sessionLoadout =
      loadout && sessionDetail
        ? {
            id: sessionDetail.session.id,
            name: sessionDetail.session.name,
            weapons: loadout.weapons,
            weaponMetadata: sessionDetail.weaponMetadata,
            matches: sessionDetail.matches
              .filter(
                (match) =>
                  match.snapshotId === snapshotId &&
                  hasMatchLoadoutConfidence(match.confidenceLevel),
              )
              .map(
                ({
                  activityId,
                  period,
                  hasPerformance,
                  kills,
                  weaponKills,
                  precisionKills,
                }) => ({
                  activityId,
                  period,
                  hasPerformance,
                  kills,
                  weaponKills,
                  precisionKills,
                }),
              ),
          }
        : undefined;

    if (
      sessionId &&
      (!sessionLoadout || sessionDetail?.session.status === 'pending')
    ) {
      optOutPublicCache(context);
    } else {
      markPublicCacheable(context);
    }

    return { matches, totalCount, truncated, sessionLoadout };
  } catch (err) {
    optOutPublicCache(context);
    log.error(
      err instanceof Error ? err : 'Failed to fetch loadout telemetry',
      { snapshot: { id: snapshotId, userId, characterId } },
    );
    return {
      matches: [],
      totalCount: 0,
      truncated: false,
      error: 'Failed to load loadout metrics',
    };
  }
}

export function LoadoutMetrics({ loaderData, params }: Route.ComponentProps) {
  const { matches, totalCount, truncated, error, sessionLoadout } = loaderData;
  const { snapshot, path } = useLoadoutData();
  const { profile } = useOptionalProfileData() ?? {};

  const loadoutName = snapshot?.name || 'Loadout';
  const displayName = profile?.displayName;
  const pageTitle = displayName
    ? `${loadoutName} Metrics - ${displayName} | 1 Trick`
    : `${loadoutName} Metrics | 1 Trick`;
  const pageDescription =
    snapshot?.description ||
    `Analyze Destiny 2 performance over time and by map/mode for ${displayName ? `${displayName}'s ` : ''}${loadoutName} on 1 Trick.`;
  const canonicalUrl = path ? `${path}/metrics` : '';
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

  const [time, setTime] = useState<TimeWindow | CustomTimeWindow>('all-time');
  const [gameMode, setGameMode] = useState<GameMode>('allGameModes');

  const customTime = useMemo(() => {
    return timeWindowToCustom(time, matches);
  }, [time, matches]);

  const matchSeries = useMemo(() => {
    return generateMatchSeries(matches, customTime, gameMode);
  }, [matches, customTime, gameMode]);

  const sessionKillBreakdown = useMemo(() => {
    if (!sessionLoadout) return undefined;

    const visibleActivities = new Set(
      matchSeries.points.map(({ activityId }) => activityId),
    );
    return getSessionMatchKillBreakdown(
      sessionLoadout.matches.filter(({ activityId }) =>
        visibleActivities.has(activityId),
      ),
      sessionLoadout.weaponMetadata,
    );
  }, [matchSeries.points, sessionLoadout]);

  const mapData = useMemo(() => {
    return generateMapTelemetry(matches, customTime, gameMode);
  }, [matches, customTime, gameMode]);

  if (error || matches.length === 0) {
    return (
      <>
        {metaTags}
        <Empty
          title={error ? 'Unable to Load Metrics' : 'No Metrics Recorded Yet'}
          description={
            error
              ? 'We encountered an error loading performance metrics for this loadout.'
              : 'Play matches with this loadout to see performance metrics and charts!'
          }
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {metaTags}
      {truncated && (
        <TelemetryTruncationNotice
          shownCount={matches.length}
          totalCount={totalCount}
        />
      )}
      <MetricsFilterBar
        time={time}
        onTimeChange={setTime}
        gameMode={gameMode}
        onGameModeChange={setGameMode}
      />

      {matchSeries.points.length === 0 ? (
        <Empty
          title="No Matches in Selected Filter"
          description="Try expanding the date range or switching back to All Modes to view telemetry for this loadout."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {sessionLoadout && sessionKillBreakdown && (
            <section className="flex flex-col gap-4 rounded-lg border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div>
                  <h2 className="font-sans text-base font-semibold tracking-tight text-foreground sm:text-lg">
                    Session weapon kills
                  </h2>
                  <Link
                    to={`/profile/${params.id}/c/${params.characterId}/sessions/${sessionLoadout.id}/metrics`}
                    className="text-sm text-muted-foreground underline-offset-2 hover:underline"
                  >
                    {sessionLoadout.name || 'View session'}
                  </Link>
                </div>
                <span className="font-semibold tabular-nums">
                  <SessionKillShare breakdown={sessionKillBreakdown}>
                    {sessionKillBreakdown.totalKills} kills
                  </SessionKillShare>
                </span>
              </div>
              <SessionLoadoutWeapons
                weapons={sessionLoadout.weapons}
                breakdown={sessionKillBreakdown}
                showHint={sessionLoadout.weapons.some(({ icon }) =>
                  Boolean(icon),
                )}
              />
            </section>
          )}
          <MetricsTrendPanel
            points={matchSeries.points}
            summary={matchSeries.summary}
            syncId="loadout-performance"
          />
          <MapTelemetryPanel data={mapData} />
        </div>
      )}
    </div>
  );
}

export default LoadoutMetrics;
