import { useCallback, useMemo } from 'react';
import { type ShouldRevalidateFunctionArgs, data } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type TelemetryMatch,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { MetricsTrendPanel } from '~/charts/metrics-trend';
import { Empty } from '~/components/empty';
import { MetricsFilterBar } from '~/components/metrics-filter-bar';
import { TelemetryTruncationNotice } from '~/components/telemetry-truncation-notice';
import { useMetricsUrlFilters } from '~/hooks/use-metrics-url-filters';
import {
  useLoadoutData,
  useOptionalProfileData,
} from '~/hooks/use-route-loaders';
import {
  type MatchPoint,
  generateMapTelemetry,
  generateMatchSeries,
  timeWindowToCustom,
} from '~/lib/metrics';
import { buildTelemetryKillBreakdown } from '~/lib/metrics-gear-filters';

import type { Route } from './+types/loadout-metrics';

const unavailableMetrics = {
  matches: [] as TelemetryMatch[],
  weapons: {} as Record<string, TelemetryWeaponSummary>,
  hasWeaponTelemetry: false,
  totalCount: 0,
  truncated: false,
  error: 'Failed to load loadout metrics',
};

export async function loader({ params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { id: userId, characterId, snapshotId } = params;
  log.set({
    route: 'routes/loadout-metrics',
    snapshot: { id: snapshotId, userId, characterId },
  });

  let result: Awaited<ReturnType<typeof getCharacterTelemetry<false>>>;
  try {
    result = await getCharacterTelemetry({
      path: { userId, characterId },
      query: { snapshotId },
    });
  } catch (err) {
    optOutPublicCache(context);
    log.error(
      err instanceof Error ? err : 'Failed to fetch loadout telemetry',
      { snapshot: { id: snapshotId, userId, characterId } },
    );
    return unavailableMetrics;
  }

  const { data: telemetry, error, response } = result;
  if (response?.status === 404) {
    optOutPublicCache(context);
    log.set({ snapshot: { id: snapshotId, found: false } });
    throw data('Loadout Not Found', { status: 404, statusText: 'Not Found' });
  }

  if (error) {
    optOutPublicCache(context);
    log.error('Failed to fetch loadout telemetry', {
      snapshot: { id: snapshotId, userId, characterId, error },
    });
    return unavailableMetrics;
  }

  const matches = telemetry?.matches ?? [];
  const hasWeaponTelemetry = telemetry?.weapons != null;
  const weapons = telemetry?.weapons ?? {};
  const totalCount = telemetry?.totalCount ?? matches.length;
  const truncated = Boolean(telemetry?.truncated);

  log.set({
    snapshot: {
      id: snapshotId,
      userId,
      characterId,
      matchCount: matches.length,
      weaponCount: Object.keys(weapons).length,
      totalCount,
      truncated,
    },
  });

  markPublicCacheable(context);

  return {
    matches,
    weapons,
    hasWeaponTelemetry,
    totalCount,
    truncated,
    error: undefined,
  };
}

export function shouldRevalidate({
  currentParams,
  nextParams,
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== 'GET') {
    return defaultShouldRevalidate;
  }
  if (
    currentParams.id !== nextParams.id ||
    currentParams.characterId !== nextParams.characterId ||
    currentParams.snapshotId !== nextParams.snapshotId
  ) {
    return true;
  }
  if (currentUrl.pathname !== nextUrl.pathname) {
    return true;
  }
  if (currentUrl.href === nextUrl.href) {
    return defaultShouldRevalidate;
  }
  return false;
}

export function LoadoutMetrics({ loaderData }: Route.ComponentProps) {
  const {
    matches,
    weapons = {},
    hasWeaponTelemetry,
    totalCount,
    truncated,
    error,
  } = loaderData;
  const { snapshot, path } = useLoadoutData();
  const profileData = useOptionalProfileData();

  const loadoutName = snapshot?.name || 'Loadout';
  const displayName = profileData?.profile?.displayName;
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

  const { time, setTime, gameMode, setGameMode, mapFilters, setMapFilters } =
    useMetricsUrlFilters();

  const customTime = useMemo(() => {
    return timeWindowToCustom(time, matches);
  }, [time, matches]);

  const matchSeries = useMemo(() => {
    return generateMatchSeries(matches, customTime, gameMode);
  }, [matches, customTime, gameMode]);

  const mapData = useMemo(() => {
    return generateMapTelemetry(matches, customTime, gameMode);
  }, [matches, customTime, gameMode]);

  const matchByActivityId = useMemo(
    () => new Map(matches.map((match) => [match.activityId, match])),
    [matches],
  );

  const resolveKillBreakdown = useCallback(
    (visiblePoints: readonly MatchPoint[]) => {
      const visibleMatches: TelemetryMatch[] = [];
      for (const point of visiblePoints) {
        const match = matchByActivityId.get(point.activityId);
        if (match) {
          visibleMatches.push(match);
        }
      }
      return buildTelemetryKillBreakdown(visibleMatches, weapons, undefined, {
        hasWeaponTelemetry,
      });
    },
    [matchByActivityId, weapons, hasWeaponTelemetry],
  );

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
          <MetricsTrendPanel
            points={matchSeries.points}
            summary={matchSeries.summary}
            isOwner={profileData?.type === 'owner'}
            resolveKillBreakdown={resolveKillBreakdown}
            syncId="loadout-performance"
          />
          <MapTelemetryPanel
            data={mapData}
            filterState={mapFilters}
            onFilterStateChange={setMapFilters}
          />
        </div>
      )}
    </div>
  );
}

export default LoadoutMetrics;
