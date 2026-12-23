import { ExternalLink } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { SessionLoadout, SessionMatch, TelemetryMatch } from '~/api';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { Empty } from '~/components/empty';
import { EmptyFilteredMatches } from '~/components/session-companions';
import {
  SessionKillShare,
  SessionLoadoutWeapons,
} from '~/components/session-kill-share';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';
import {
  useOptionalProfileData,
  useSessionData,
} from '~/hooks/use-route-loaders';
import { useSessionOutletCompanionFilter } from '~/hooks/use-session-companion-filter';
import {
  type TelemetrySummary,
  generateMapTelemetry,
  sessionMatchesToTelemetry,
  summarizeMatchSamples,
  timeWindowToCustom,
} from '~/lib/metrics';
import { buildSessionOgImageUrl } from '~/lib/og-url';
import {
  getEfficiencyColorClass,
  getKdColorClass,
  getWinRateColorClass,
} from '~/lib/semantic-colors';
import { formatCompanionFilterPhrase } from '~/lib/session-companions';
import {
  type SessionKillBreakdown,
  getSessionMatchKillBreakdown,
} from '~/lib/session-kill-share';
import { Performance } from '~/organisims/performance';

import type { Route } from './+types/session-metrics';

export function SessionMetrics({ params }: Route.ComponentProps) {
  const { matches, loadouts, participants, session, path, weaponMetadata } =
    useSessionData();
  const { profile } = useOptionalProfileData() ?? {};
  const { characterId, id } = params;

  const {
    selectedCompanions,
    excludedCompanions,
    hasActiveFilter: hasTeammateFilter,
    hasModeOrLoadoutFilter,
    filteredMatches,
    sessionSummary,
    clearFilters,
  } = useSessionOutletCompanionFilter({
    session,
    matches,
    loadouts,
    participants,
  });

  const isFiltered = hasTeammateFilter || hasModeOrLoadoutFilter;
  const { data, overallItem } = useMemo(() => {
    if (filteredMatches.length === 0) {
      return { data: [], overallItem: undefined };
    }
    const telemetry = sessionMatchesToTelemetry(filteredMatches);
    const grouped = new Map<string, SessionMatch[]>();
    for (const match of filteredMatches) {
      const { snapshotId, confidenceLevel } = match;
      if (
        !snapshotId ||
        !loadouts?.[snapshotId] ||
        !hasMatchLoadoutConfidence(confidenceLevel)
      )
        continue;
      const group = grouped.get(snapshotId);
      if (group) group.push(match);
      else grouped.set(snapshotId, [match]);
    }
    const data = [...grouped.entries()]
      .map(([snapshotId, group]) => ({
        snapshotId,
        group,
        samples: sessionMatchesToTelemetry(group),
      }))
      .filter(({ samples }) => samples.length > 0)
      .sort((first, second) => second.samples.length - first.samples.length)
      .map(({ snapshotId, group, samples }) => ({
        snapshotId,
        ...getLoadoutData(
          samples,
          getSessionMatchKillBreakdown(group, weaponMetadata),
        ),
      }));

    const summary =
      (isFiltered ? undefined : sessionSummary) ??
      summarizeMatchSamples(telemetry);
    return {
      data,
      overallItem: telemetry.length
        ? getLoadoutData(
            telemetry,
            getSessionMatchKillBreakdown(
              filteredMatches,
              weaponMetadata,
              isFiltered ? undefined : session?.summary,
            ),
            loadouts,
            summary,
          )
        : undefined,
    };
  }, [
    filteredMatches,
    isFiltered,
    loadouts,
    session?.summary,
    sessionSummary,
    weaponMetadata,
  ]);

  const sessionName = session?.name || 'Session';
  const displayName = profile?.displayName;
  const sessionNameText = session?.name ? ` ${session.name}` : '';

  const pageTitle = displayName
    ? `${sessionName} - ${displayName} Metrics | 1 Trick`
    : `${sessionName} Metrics | 1 Trick`;

  const pageDescription =
    session?.description ||
    `View per-loadout performance metrics for ${displayName ?? 'player'}'s session${sessionNameText} on 1 Trick.`;

  const canonicalUrl = path ? `${path}/metrics` : '';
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

  if (!matches || matches.length === 0) {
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

  const filterPhrase = formatCompanionFilterPhrase(
    selectedCompanions,
    excludedCompanions,
  );

  if (hasModeOrLoadoutFilter && filteredMatches.length === 0) {
    return (
      <>
        {metaTags}
        <Empty
          title="No matches found"
          description="Try changing your filters."
        />
      </>
    );
  }

  if (hasTeammateFilter && (!overallItem || filteredMatches.length === 0)) {
    return (
      <div className="mt-4">
        {metaTags}
        <EmptyFilteredMatches
          selectedCompanions={selectedCompanions}
          excludedCompanions={excludedCompanions}
          onClearFilters={clearFilters}
          context="metrics"
        />
      </div>
    );
  }

  if (!overallItem) {
    return (
      <>
        {metaTags}
        <Empty
          title="Match Stats Unavailable"
          description="Stats will appear when match processing is complete."
        />
      </>
    );
  }

  const { stats, matchStats, rawStats, mapData: overallMapData } = overallItem;
  const loadoutBasePath = `/profile/${id}/c/${characterId}/loadouts`;
  const firstLoadoutWithWeaponStats = data.find(
    ({ snapshotId, killBreakdown }) =>
      killBreakdown && loadouts?.[snapshotId]?.weapons.some(({ icon }) => icon),
  )?.snapshotId;
  const matchCount = `${filteredMatches.length} ${filteredMatches.length === 1 ? 'match' : 'matches'}`;
  let overallCaption =
    'Stats for all games including ones where no snapshot was found.';
  if (hasModeOrLoadoutFilter) {
    overallCaption = `Stats for ${matchCount} matching your filters.`;
  } else if (hasTeammateFilter) {
    overallCaption = `Stats for ${matchCount} ${filterPhrase}, including games where no snapshot was found.`;
  }

  return (
    <div className="mt-4 flex flex-col gap-14">
      {metaTags}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 border-b border-border pb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground sm:text-sm">
            Session Metrics
          </span>
          <h2 className="scroll-m-20 font-heading text-3xl font-normal tracking-wide text-foreground sm:text-4xl">
            Overall
          </h2>
        </div>
        <div className="flex flex-col gap-4 md:flex-row md:gap-0 md:divide-x md:divide-border/60">
          <Performance stats={stats} size="lg" className="md:pr-6" />
          <Performance stats={matchStats} size="lg" className="md:px-6" />
          <Performance stats={rawStats} size="lg" className="md:pl-6" />
        </div>
        <div className="text-sm text-muted-foreground">{overallCaption}</div>
        <MapTelemetryPanel
          data={overallMapData}
          title="Session Map Telemetry"
          description="Overall map performance across this session, including your top build per map."
          showBestLoadout
          loadoutBasePath={loadoutBasePath}
        />
      </div>

      {data.length > 0 && (
        <div className="flex flex-col gap-12">
          <h3 className="scroll-m-20 border-b border-border pb-2 font-heading text-2xl font-normal tracking-wide text-foreground sm:text-3xl">
            By Loadout
          </h3>
          <div className="flex flex-col gap-10 divide-y divide-border/60">
            {data.map(
              ({
                snapshotId,
                stats,
                mapData,
                matchStats,
                rawStats,
                killBreakdown,
              }) => {
                const loadout = loadouts?.[snapshotId];
                if (!loadout) {
                  return null;
                }

                return (
                  <div
                    className="flex flex-col gap-5 pt-10 first:pt-0"
                    key={snapshotId}
                  >
                    <Link
                      to={`${loadoutBasePath}/${snapshotId}`}
                      className="group inline-flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-3.5 py-2 text-base font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:w-fit sm:justify-start sm:px-2.5 sm:py-1 sm:text-sm"
                    >
                      <span className="truncate group-hover:underline">
                        {loadout.name || 'Snapshot'}
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary sm:h-3.5 sm:w-3.5" />
                    </Link>
                    <SessionLoadoutWeapons
                      weapons={loadout.weapons}
                      breakdown={killBreakdown}
                      showHint={snapshotId === firstLoadoutWithWeaponStats}
                    />
                    <div className="flex flex-col gap-4 md:flex-row md:gap-0 md:divide-x md:divide-border/60">
                      <Performance
                        stats={stats}
                        size="lg"
                        className="md:pr-6"
                      />
                      <Performance
                        stats={matchStats}
                        size="lg"
                        className="md:px-6"
                      />
                      <Performance
                        stats={rawStats}
                        size="lg"
                        className="md:pl-6"
                      />
                    </div>
                    <MapTelemetryPanel
                      data={mapData}
                      title="Loadout Map Telemetry"
                      description="Strong vs. swap-candidate maps for this loadout during the session."
                    />
                  </div>
                );
              },
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionMetrics;

function getLoadoutData(
  matches: TelemetryMatch[],
  killBreakdown?: SessionKillBreakdown,
  loadouts?: Record<string, SessionLoadout>,
  summary: TelemetrySummary = summarizeMatchSamples(matches),
) {
  const { games, kills, deaths, assists, kd, kda, winPct } = summary;
  return {
    killBreakdown,
    rawStats: [
      {
        label: 'Kills',
        value: (
          <SessionKillShare breakdown={killBreakdown}>{kills}</SessionKillShare>
        ),
      },
      { label: 'Deaths', value: deaths.toString() },
      { label: 'Assists', value: assists.toString() },
    ],
    stats: [
      {
        label: 'K/D',
        value: kd.toFixed(2),
        valueClassName: getKdColorClass(kd),
      },
      {
        label: 'Efficiency',
        value: kda.toFixed(2),
        valueClassName: getEfficiencyColorClass(kda),
      },
    ],
    matchStats: [
      { label: 'Matches', value: games.toString() },
      {
        label: 'Win Rate',
        value: `${winPct}%`,
        valueClassName: getWinRateColorClass(winPct),
      },
    ],
    mapData: generateMapTelemetry(
      matches,
      timeWindowToCustom('all-time', matches),
      'allGameModes',
      loadouts,
    ),
  };
}
