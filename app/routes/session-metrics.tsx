import { ExternalLink } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { SessionLoadout, TelemetryMatch } from '~/api';
import { calculatePercentage, calculateRatio } from '~/calculations/precision';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { Empty } from '~/components/empty';
import { EmptyFilteredMatches } from '~/components/session-companions';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';
import { WeaponHeader } from '~/components/weapon-header';
import {
  useOptionalProfileData,
  useSessionData,
} from '~/hooks/use-route-loaders';
import { useSessionOutletCompanionFilter } from '~/hooks/use-session-companion-filter';
import {
  generateMapTelemetry,
  sessionMatchesToTelemetry,
  timeWindowToCustom,
} from '~/lib/metrics';
import { buildSessionOgImageUrl } from '~/lib/og-url';
import { formatCompanionFilterPhrase } from '~/lib/session-companions';
import { Performance } from '~/organisims/performance';

import type { Route } from './+types/session-metrics';

export function SessionMetrics({ params }: Route.ComponentProps) {
  const { matches, loadouts, participants, session, path } = useSessionData();
  const { profile } = useOptionalProfileData() ?? {};
  const { characterId, id } = params;

  const {
    selectedCompanions,
    excludedCompanions,
    hasActiveFilter: hasTeammateFilter,
    filteredMatches,
    clearFilters,
  } = useSessionOutletCompanionFilter({
    session,
    matches,
    participants,
  });

  const { data, overallItem } = useMemo(() => {
    if (filteredMatches.length === 0) {
      return { data: [], overallItem: undefined };
    }
    const telemetry = sessionMatchesToTelemetry(filteredMatches);
    const grouped = new Map<string, TelemetryMatch[]>();
    for (const match of telemetry) {
      const { snapshotId, snapshotConfidence } = match;
      if (
        !snapshotId ||
        !loadouts?.[snapshotId] ||
        !hasMatchLoadoutConfidence(snapshotConfidence)
      )
        continue;
      const group = grouped.get(snapshotId);
      if (group) group.push(match);
      else grouped.set(snapshotId, [match]);
    }
    const data = Array.from(grouped.entries())
      .sort(([, a], [, b]) => b.length - a.length)
      .map(([snapshotId, group]) => ({ snapshotId, ...getLoadoutData(group) }));
    return {
      data,
      overallItem: telemetry.length
        ? getLoadoutData(telemetry, loadouts)
        : undefined,
    };
  }, [filteredMatches, loadouts]);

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
  const overallCaption = hasTeammateFilter
    ? `Stats for ${filteredMatches.length} ${filteredMatches.length === 1 ? 'match' : 'matches'} ${filterPhrase}, including games where no snapshot was found.`
    : 'Stats for all games including ones where no snapshot was found.';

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
          <div className="flex flex-col gap-16">
            {data.map(
              ({ snapshotId, stats, mapData, matchStats, rawStats }) => {
                const loadout = loadouts?.[snapshotId];
                if (!loadout) {
                  return null;
                }

                return (
                  <div className="flex flex-col gap-5" key={snapshotId}>
                    <Link
                      to={`${loadoutBasePath}/${snapshotId}`}
                      className="group inline-flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2 text-base font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:w-fit sm:justify-start sm:rounded-md sm:px-2.5 sm:py-1 sm:text-sm"
                    >
                      <span className="truncate group-hover:underline">
                        {loadout.name || 'Snapshot'}
                      </span>
                      <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary sm:h-3.5 sm:w-3.5" />
                    </Link>
                    <div className="flex flex-row gap-4">
                      {loadout.weapons.map((weapon) => (
                        <WeaponHeader
                          key={String(weapon.bucketHash)}
                          sessionWeapon={weapon}
                          onlyIcon
                        />
                      ))}
                    </div>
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
  loadouts?: Record<string, SessionLoadout>,
) {
  const { wins, kills, deaths, assists } = matches.reduce(
    (totals, match) => {
      totals.kills += match.kills;
      totals.deaths += match.deaths;
      totals.assists += match.assists;
      totals.wins += Number(match.won);
      return totals;
    },
    { wins: 0, kills: 0, deaths: 0, assists: 0 },
  );

  const winPercentage = calculatePercentage(wins, matches.length);
  return {
    rawStats: [
      { label: 'Kills', value: kills.toString() },
      { label: 'Deaths', value: deaths.toString() },
      { label: 'Assists', value: assists.toString() },
    ],
    stats: [
      { label: 'K/D', value: calculateRatio(kills, deaths).toFixed(2) },
      {
        label: 'Efficiency',
        value: calculateRatio(kills + assists, deaths).toFixed(2),
      },
    ],
    matchStats: [
      { label: 'Matches', value: matches.length.toString() },
      {
        label: 'Win Rate',
        value: `${winPercentage.toFixed(0)}%`,
        valueClassName:
          winPercentage >= 50
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-red-600 dark:text-red-400',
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
