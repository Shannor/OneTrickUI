import { useCallback, useMemo, useState } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type TelemetryMatch,
  type TelemetrySnapshotSummary,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { ProfileMetricsTrendPanel } from '~/charts/metrics-trend';
import { Empty } from '~/components/empty';
import { CharacterMetricsFilterDrawer } from '~/components/gear-filters';
import { MetricsAnchorInsights } from '~/components/metrics-anchor-insights';
import { MetricsFilterBar } from '~/components/metrics-filter-bar';
import { MetricsWeaponFrames } from '~/components/metrics-weapon-frames';
import { ShareLinkButton } from '~/components/share-link-button';
import { TelemetryTruncationNotice } from '~/components/telemetry-truncation-notice';
import { Button } from '~/components/ui/button';
import { useMetricsGearFilters } from '~/hooks/use-metrics-gear-filters';
import { useMetricsUrlFilters } from '~/hooks/use-metrics-url-filters';
import { useOptionalProfileData } from '~/hooks/use-route-loaders';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterSelection,
  type GearFrameFilter,
  getGearFrameFilters,
  writeGearFilters,
} from '~/lib/gear-filters';
import {
  type MatchPoint,
  filterTelemetryMatches,
  generateMapTelemetry,
  generateMatchSeries,
  timeWindowToCustom,
} from '~/lib/metrics';
import { buildTelemetryKillBreakdown } from '~/lib/metrics-gear-filters';
import {
  type AnchorWeaponSlot,
  type MapFitPivotSuggestion,
  deriveMetricsAnchorGearInsights,
} from '~/lib/metrics-gear-insights';
import {
  type AnchorWeaponTarget,
  deriveWeaponRollComparison,
} from '~/lib/metrics-perk-insights';
import {
  DEFAULT_METRICS_MODE,
  DEFAULT_METRICS_TIME,
  EMPTY_METRICS_WEAPON_FRAME_SELECTION,
  type MetricsWeaponFrameSelection,
  buildCharacterMetricsShareSearch,
  parseMetricsWeaponFrameSelection,
  writeMetricsGameModeFilter,
  writeMetricsTimeFilter,
  writeMetricsWeaponFrameSelection,
} from '~/lib/metrics-url-filters';
import { deriveWeaponTypeFrames } from '~/lib/metrics-weapon-frames';
import { getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/character-metrics';

export async function loader({ params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { id: userId, characterId } = params;

  log.set({
    route: 'routes/character-metrics',
    metrics: { userId, characterId },
  });

  try {
    const { data, error } = await getCharacterTelemetry({
      path: { userId, characterId },
    });

    if (error) {
      optOutPublicCache(context);
      log.error('Failed to fetch character telemetry', {
        metrics: { userId, characterId, error },
      });
      return {
        matches: [] as TelemetryMatch[],
        snapshots: {} as Record<string, TelemetrySnapshotSummary>,
        weapons: {} as Record<string, TelemetryWeaponSummary>,
        hasWeaponTelemetry: false,
        totalCount: 0,
        truncated: false,
        error: 'Failed to load character metrics',
      };
    }

    const matches = data?.matches ?? [];
    const snapshots = data?.snapshots ?? {};
    const hasWeaponTelemetry = data?.weapons != null;
    const weapons = data?.weapons ?? {};
    const totalCount = data?.totalCount ?? matches.length;
    const truncated = Boolean(data?.truncated);

    log.set({
      metrics: {
        userId,
        characterId,
        matchCount: matches.length,
        snapshotCount: Object.keys(snapshots).length,
        weaponCount: Object.keys(weapons).length,
        totalCount,
        truncated,
      },
    });

    markPublicCacheable(context);

    return {
      matches,
      snapshots,
      weapons,
      hasWeaponTelemetry,
      totalCount,
      truncated,
      error: undefined,
    };
  } catch (err) {
    optOutPublicCache(context);
    log.error(
      err instanceof Error ? err : 'Failed to fetch character telemetry',
      { metrics: { userId, characterId } },
    );
    return {
      matches: [] as TelemetryMatch[],
      snapshots: {} as Record<string, TelemetrySnapshotSummary>,
      weapons: {} as Record<string, TelemetryWeaponSummary>,
      hasWeaponTelemetry: false,
      totalCount: 0,
      truncated: false,
      error: 'Failed to load character metrics',
    };
  }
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
    currentParams.characterId !== nextParams.characterId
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

export function CharacterMetrics({ loaderData, params }: Route.ComponentProps) {
  const {
    matches,
    snapshots,
    weapons = {},
    hasWeaponTelemetry,
    totalCount,
    truncated,
    error,
  } = loaderData;
  const { id: userId, characterId } = params;
  const profileData = useOptionalProfileData();
  const profile = profileData?.profile;
  const isOwner = profileData?.isOwner;

  const activeCharacter = profile?.characters?.find(
    (char) => char.id === characterId,
  );
  const classLabel = activeCharacter?.class ? `${activeCharacter.class} ` : '';
  const displayName = profile?.displayName;

  const headingTitle = isOwner
    ? `${classLabel}Metrics`.trim()
    : `${displayName ?? 'Guardian'}'s ${classLabel}Metrics`.replace(
        /\s+/g,
        ' ',
      );
  const pageTitle = displayName
    ? `${classLabel}Metrics - ${displayName} | 1 Trick`
    : `${headingTitle} | 1 Trick`;
  const pageDescription = `Explore cross-loadout Crucible telemetry, rolling consistency trends, and strong vs. swap maps for ${displayName ? `${displayName}'s ` : ''}${activeCharacter?.class ?? 'Guardian'} on 1 Trick.`;
  const origin = getSiteOrigin();
  const canonicalUrl =
    userId && characterId
      ? `https://d2onetrick.com/profile/${userId}/c/${characterId}/metrics`
      : '';

  const metaTags = (
    <>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:type" content="website" />
      {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
      <meta property="og:image" content={`${origin}/og-image.png`} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={`${origin}/twitter-image.png`} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
    </>
  );

  const {
    searchParams,
    updateSearchParams,
    time,
    setTime,
    gameMode,
    setGameMode,
    mapFilters,
    setMapFilters,
    hasActiveUrlFilter,
  } = useMetricsUrlFilters();

  const customTime = useMemo(() => {
    return timeWindowToCustom(time, matches);
  }, [time, matches]);

  const scopedBaselineMatches = useMemo(() => {
    return filterTelemetryMatches(customTime, matches, gameMode);
  }, [customTime, matches, gameMode]);

  const weaponTypes = useMemo(
    () => deriveWeaponTypeFrames(scopedBaselineMatches, snapshots, weapons),
    [scopedBaselineMatches, snapshots, weapons],
  );
  const gearFilters = useMetricsGearFilters({
    matches,
    scopedMatches: scopedBaselineMatches,
    snapshots,
    weapons,
    searchParams,
    updateSearchParams,
  });

  const weaponFrameSelection = useMemo(
    () =>
      gearFilters.hasActiveFilter
        ? EMPTY_METRICS_WEAPON_FRAME_SELECTION
        : parseMetricsWeaponFrameSelection(searchParams),
    [gearFilters.hasActiveFilter, searchParams],
  );

  const applyGearDrawer = useCallback(
    (
      filters: Partial<GearFilterSelection>,
      breakdown: MetricsWeaponFrameSelection,
    ) => {
      updateSearchParams((next) => {
        writeGearFilters(next, breakdown.weaponType ? {} : filters);
        writeMetricsWeaponFrameSelection(next, breakdown);
      });
    },
    [updateSearchParams],
  );
  const selectWeaponFrame = useCallback(
    (selection: MetricsWeaponFrameSelection) => applyGearDrawer({}, selection),
    [applyGearDrawer],
  );

  const resetMatchFilters = useCallback(() => {
    updateSearchParams((next) => {
      writeMetricsTimeFilter(next, DEFAULT_METRICS_TIME);
      writeMetricsGameModeFilter(next, DEFAULT_METRICS_MODE);
      writeGearFilters(next, {});
      writeMetricsWeaponFrameSelection(
        next,
        EMPTY_METRICS_WEAPON_FRAME_SELECTION,
      );
    });
  }, [updateSearchParams]);

  const matchSeries = useMemo(() => {
    return generateMatchSeries(
      gearFilters.filteredMatches,
      customTime,
      gameMode,
    );
  }, [gearFilters.filteredMatches, customTime, gameMode]);

  const mapData = useMemo(() => {
    return generateMapTelemetry(
      gearFilters.filteredMatches,
      customTime,
      gameMode,
      snapshots,
    );
  }, [gearFilters.filteredMatches, customTime, gameMode, snapshots]);

  const scopedGearMatches = useMemo(() => {
    if (!gearFilters.hasActiveFilter) {
      return scopedBaselineMatches;
    }
    return filterTelemetryMatches(
      customTime,
      gearFilters.filteredMatches,
      gameMode,
    );
  }, [
    customTime,
    gameMode,
    gearFilters.filteredMatches,
    gearFilters.hasActiveFilter,
    scopedBaselineMatches,
  ]);

  const scopedGearMatchesWithoutRoll = useMemo(() => {
    if (!gearFilters.filters.weaponRoll) {
      return scopedGearMatches;
    }
    return filterTelemetryMatches(
      customTime,
      gearFilters.filteredMatchesWithoutRoll,
      gameMode,
    );
  }, [
    customTime,
    gameMode,
    gearFilters.filteredMatchesWithoutRoll,
    gearFilters.filters.weaponRoll,
    scopedGearMatches,
  ]);

  const rollComparison = useMemo(() => {
    const anchorWeapons: AnchorWeaponTarget[] = [];
    if (gearFilters.filters.kinetic) {
      anchorWeapons.push({
        slot: 'kinetic',
        weaponHash: gearFilters.filters.kinetic,
      });
    }
    if (gearFilters.filters.energy) {
      anchorWeapons.push({
        slot: 'energy',
        weaponHash: gearFilters.filters.energy,
      });
    }
    if (gearFilters.filters.power) {
      anchorWeapons.push({
        slot: 'power',
        weaponHash: gearFilters.filters.power,
      });
    }
    return deriveWeaponRollComparison({
      matches: scopedGearMatchesWithoutRoll,
      snapshots,
      weapons,
      anchorWeapons,
    });
  }, [
    gearFilters.filters.energy,
    gearFilters.filters.kinetic,
    gearFilters.filters.power,
    scopedGearMatchesWithoutRoll,
    snapshots,
    weapons,
  ]);

  const [frameComparisonKey, setFrameComparisonKey] =
    useState<GearFrameFilter['key']>();
  const frameComparisons = useMemo(
    () =>
      getGearFrameFilters(gearFilters.filters).flatMap((frame) => {
        const slot = frame.slot;
        const options = slot
          ? gearFilters.options[slot].frames
          : gearFilters.options.intrinsicFrames;
        const item = options?.find(({ value }) => value === frame.hash);
        if (!item) return [];
        const slotLabel = slot ? GEAR_WEAPON_SLOT_LABELS[slot] : undefined;
        return [
          {
            ...frame,
            slotLabel,
            name: slotLabel ? `${slotLabel} · ${item.label}` : item.label,
          },
        ];
      }),
    [gearFilters.filters, gearFilters.options],
  );
  const frameComparison =
    frameComparisons.find(({ key }) => key === frameComparisonKey) ??
    frameComparisons[0];
  const hasOpenFrameSlot = GEAR_WEAPON_SLOTS.some(
    (slot) => !gearFilters.filters[`${slot}Frame`],
  );
  const anchorInsights = useMemo(() => {
    return deriveMetricsAnchorGearInsights({
      scopedBaselineMatches,
      scopedGearMatches,
      snapshots,
      weapons,
      filters: gearFilters.filters,
      hasWeaponTelemetry,
      frameComparison,
    });
  }, [
    scopedBaselineMatches,
    scopedGearMatches,
    snapshots,
    weapons,
    gearFilters.filters,
    hasWeaponTelemetry,
    frameComparison,
  ]);

  const {
    setKinetic,
    setEnergy,
    setIntrinsicFrame,
    setSlotFrame,
    replaceGearFilters,
  } = gearFilters;

  const handleSelectPartner = useCallback(
    (slot: AnchorWeaponSlot, itemHash: string) => {
      if (slot === 'kinetic') {
        setKinetic(itemHash);
        return;
      }
      setEnergy(itemHash);
    },
    [setEnergy, setKinetic],
  );

  const handleApplyMapPivot = useCallback(
    (pivot: MapFitPivotSuggestion) => {
      if (pivot.kind === 'intrinsicFrame') {
        if (pivot.slot) {
          setSlotFrame(pivot.slot, pivot.id);
        } else {
          setIntrinsicFrame(pivot.id);
        }
        return;
      }
      if (pivot.kind === 'exoticArmor') {
        replaceGearFilters({ exoticArmor: pivot.id });
        return;
      }
      if (pivot.kind === 'weapon') {
        if (pivot.slot === 'kinetic') {
          replaceGearFilters({ kinetic: pivot.id });
        } else if (pivot.slot === 'energy') {
          replaceGearFilters({ energy: pivot.id });
        } else if (pivot.slot === 'power') {
          replaceGearFilters({ power: pivot.id });
        }
        return;
      }
      if (pivot.kind === 'weaponType') {
        if (pivot.slot === 'kinetic') {
          replaceGearFilters({ kineticType: pivot.id });
        } else if (pivot.slot === 'energy') {
          replaceGearFilters({ energyType: pivot.id });
        } else if (pivot.slot === 'power') {
          replaceGearFilters({ powerType: pivot.id });
        }
      }
    },
    [replaceGearFilters, setIntrinsicFrame, setSlotFrame],
  );

  const matchByActivityId = useMemo(
    () =>
      new Map(
        gearFilters.filteredMatches.map((match) => [match.activityId, match]),
      ),
    [gearFilters.filteredMatches],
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
      return buildTelemetryKillBreakdown(visibleMatches, weapons, snapshots, {
        highlightedWeaponHashes: [
          gearFilters.filters.kinetic,
          gearFilters.filters.energy,
          gearFilters.filters.power,
        ],
        hasWeaponTelemetry,
      });
    },
    [
      matchByActivityId,
      weapons,
      snapshots,
      hasWeaponTelemetry,
      gearFilters.filters.kinetic,
      gearFilters.filters.energy,
      gearFilters.filters.power,
    ],
  );

  const handleExpandTimeWindow = useCallback(() => {
    setTime('all-time');
  }, [setTime]);

  const handleExpandGameMode = useCallback(() => {
    setGameMode('allGameModes');
  }, [setGameMode]);

  const canExpandTimeWindow = time !== 'all-time';
  const canExpandGameMode = gameMode !== 'allGameModes';
  const hasAnyShareableFilter =
    hasActiveUrlFilter ||
    gearFilters.hasActiveFilter ||
    Boolean(weaponFrameSelection.weaponType);
  const shareUrl = useMemo(() => {
    const shareSearch = buildCharacterMetricsShareSearch({
      time,
      gameMode,
      gearFilters: gearFilters.filters,
      mapFilters,
      weaponFrameSelection,
    });
    return userId && characterId
      ? `${origin}/profile/${userId}/c/${characterId}/metrics${shareSearch}`
      : undefined;
  }, [
    characterId,
    gameMode,
    gearFilters.filters,
    mapFilters,
    origin,
    time,
    userId,
    weaponFrameSelection,
  ]);

  const loadoutBasePath = `/profile/${userId}/c/${characterId}/loadouts`;
  const hasMatchFilters =
    gearFilters.hasActiveFilter || canExpandTimeWindow || canExpandGameMode;
  const mapDescription = gearFilters.hasActiveFilter
    ? 'Strong vs. swap-candidate maps for your active gear filter, paired with your top-performing build on each map.'
    : 'Strong vs. swap-candidate maps across all recorded loadouts, paired with your top-performing build on each map.';

  return (
    <div className="flex w-full max-w-full flex-col gap-6 overflow-hidden">
      {metaTags}

      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="scroll-m-20 text-3xl font-normal tracking-wide sm:text-4xl">
            {headingTitle}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Aggregated performance across recorded sessions and loadouts,
            showing rolling consistency and your strongest build for every
            Crucible map.
          </p>
        </div>
        {!error && matches.length > 0 && (
          <ShareLinkButton
            shareUrl={shareUrl}
            tooltip={
              hasAnyShareableFilter
                ? 'Copy shareable link with active filters'
                : 'Copy shareable metrics link'
            }
            className="self-start sm:shrink-0"
          />
        )}
      </div>

      {error || matches.length === 0 ? (
        <Empty
          title={error ? 'Unable to Load Metrics' : 'No Metrics Recorded Yet'}
          description={
            error
              ? 'We encountered an error loading cross-loadout metrics for this Guardian.'
              : 'Record a Crucible session or play matches with a tracked loadout to unlock Guardian-wide map and trend telemetry.'
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {truncated && (
            <TelemetryTruncationNotice
              shownCount={matches.length}
              totalCount={totalCount}
            />
          )}

          <div className="flex flex-col gap-3">
            <MetricsFilterBar
              time={time}
              onTimeChange={setTime}
              gameMode={gameMode}
              onGameModeChange={setGameMode}
              className="min-[360px]:grid min-[360px]:grid-cols-2 sm:flex"
            />
            <CharacterMetricsFilterDrawer
              filters={gearFilters.filters}
              options={gearFilters.options}
              totalMatches={matches.length}
              matchedCount={matchSeries.points.length}
              preview={gearFilters.previewFilters}
              weaponTypes={weaponTypes}
              breakdown={weaponFrameSelection}
              apply={applyGearDrawer}
            />
          </div>

          {matchSeries.points.length === 0 ? (
            <div className="flex flex-col gap-6">
              {rollComparison.status === 'ready' && (
                <MetricsAnchorInsights
                  rollComparison={rollComparison}
                  selectedRollKey={gearFilters.filters.weaponRoll}
                  loadoutBasePath={loadoutBasePath}
                  onSelectRoll={gearFilters.setWeaponRoll}
                />
              )}
              <MetricsWeaponFrames
                types={weaponTypes}
                selection={weaponFrameSelection}
                onChange={selectWeaponFrame}
              />
              <Empty
                title="No Matches in Selected Filter"
                description="Adjust your filters or reset them to see all recorded matches."
              >
                {hasMatchFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-center"
                    onClick={resetMatchFilters}
                  >
                    Reset filters
                  </Button>
                )}
              </Empty>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <MetricsAnchorInsights
                insights={anchorInsights}
                showFramePairings={hasOpenFrameSlot}
                frameComparisonControl={
                  frameComparisons.length > 1 && (
                    <div
                      role="group"
                      aria-label="Frame comparison slot"
                      className="flex flex-wrap items-center gap-x-3 gap-y-1"
                    >
                      <span className="text-sm font-medium">
                        Compare by slot
                      </span>
                      <div className="flex flex-wrap gap-1 rounded-lg border bg-secondary/40 p-1">
                        {frameComparisons.map(({ key, slotLabel }) => (
                          <Button
                            key={key}
                            type="button"
                            size="sm"
                            variant={
                              frameComparison?.key === key
                                ? 'secondary'
                                : 'ghost'
                            }
                            className="min-h-9"
                            aria-pressed={frameComparison?.key === key}
                            onClick={() => setFrameComparisonKey(key)}
                          >
                            {slotLabel}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )
                }
                rollComparison={rollComparison}
                selectedRollKey={gearFilters.filters.weaponRoll}
                loadoutBasePath={loadoutBasePath}
                onSelectPartner={handleSelectPartner}
                onSelectExoticArmor={gearFilters.setExoticArmor}
                onApplyMapPivot={handleApplyMapPivot}
                onSelectRoll={gearFilters.setWeaponRoll}
                onExpandTimeWindow={
                  canExpandTimeWindow ? handleExpandTimeWindow : undefined
                }
                onExpandGameMode={
                  canExpandGameMode ? handleExpandGameMode : undefined
                }
              />
              <MetricsWeaponFrames
                types={weaponTypes}
                selection={weaponFrameSelection}
                onChange={selectWeaponFrame}
              />
              <ProfileMetricsTrendPanel
                points={matchSeries.points}
                summary={matchSeries.summary}
                resolveKillBreakdown={resolveKillBreakdown}
                syncId="character-performance"
              />
              <MapTelemetryPanel
                data={mapData}
                title="All-Loadout Map Telemetry"
                description={mapDescription}
                showBestLoadout
                loadoutBasePath={loadoutBasePath}
                filterState={mapFilters}
                onFilterStateChange={setMapFilters}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default CharacterMetrics;
