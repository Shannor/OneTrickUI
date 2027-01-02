import { useCallback, useMemo, useState } from 'react';
import { Link, type ShouldRevalidateFunctionArgs } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { isLoadoutFiltersEnabled } from '~/.server/loadout-filters';
import { getRequestLogger } from '~/.server/logger';
import {
  type TelemetryMatch,
  type TelemetrySnapshotSummary,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';
import {
  CharacterMetricsStepTwoBody,
  CharacterMetricsStepTwoToolbar,
  CharacterMetricsWindowEmptyState,
} from '~/components/character-metrics';
import { Empty } from '~/components/empty';
import { GameModeTabs } from '~/components/game-mode-tabs';
import { MetricsGearLaunchpad } from '~/components/metrics-gear-launchpad';
import { MetricsWeaponFunnel } from '~/components/metrics-weapon-funnel';
import { ShareLinkButton } from '~/components/share-link-button';
import { TelemetryTruncationNotice } from '~/components/telemetry-truncation-notice';
import { Button } from '~/components/ui/button';
import { DateRangePicker } from '~/components/ui/date-range-picker';
import { useMetricsGearFilters } from '~/hooks/use-metrics-gear-filters';
import { useMetricsUrlFilters } from '~/hooks/use-metrics-url-filters';
import { useOptionalProfileData } from '~/hooks/use-route-loaders';
import {
  type GearFilterSelection,
  type GearFrameFilter,
  buildGearHandoffSearch,
  writeGearFilters,
} from '~/lib/gear-filters';
import {
  type MatchPoint,
  filterTelemetryMatches,
  generateMatchSeries,
} from '~/lib/metrics';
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
import {
  type WeaponFrameGun,
  deriveWeaponTypeFrames,
} from '~/lib/metrics-weapon-frames';
import { getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/character-metrics';

export async function loader({ params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { id: userId, characterId } = params;
  const loadoutFiltersEnabled = isLoadoutFiltersEnabled();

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
        loadoutFiltersEnabled,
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
      loadoutFiltersEnabled,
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
      loadoutFiltersEnabled,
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

const VIEW_ALL_PARAM = 'view';

export function CharacterMetrics({ loaderData, params }: Route.ComponentProps) {
  const {
    matches,
    snapshots,
    weapons = {},
    hasWeaponTelemetry,
    totalCount,
    truncated,
    loadoutFiltersEnabled = false,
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

  const {
    searchParams,
    updateSearchParams,
    time,
    customTime,
    setTime,
    gameMode,
    setGameMode,
    mapFilters,
    setMapFilters,
    hasActiveUrlFilter,
  } = useMetricsUrlFilters(matches);

  const scopedBaselineMatches = useMemo(
    () => filterTelemetryMatches(customTime, matches, gameMode),
    [customTime, matches, gameMode],
  );

  const gearFilters = useMetricsGearFilters({
    matches,
    scopedMatches: scopedBaselineMatches,
    snapshots,
    weapons,
    searchParams,
    updateSearchParams,
    preserveUnmatchedFilters: loadoutFiltersEnabled,
  });

  const showBaseline = searchParams.get(VIEW_ALL_PARAM) === 'all';
  const [lastFunnelOrigin, setLastFunnelOrigin] =
    useState<MetricsWeaponFrameSelection | null>(null);
  const [frameComparisonKey, setFrameComparisonKey] =
    useState<GearFrameFilter['key']>();

  const weaponFrameSelection = useMemo(
    () =>
      gearFilters.hasActiveFilter
        ? EMPTY_METRICS_WEAPON_FRAME_SELECTION
        : parseMetricsWeaponFrameSelection(searchParams),
    [gearFilters.hasActiveFilter, searchParams],
  );

  const isStepTwo = gearFilters.hasActiveFilter || showBaseline;

  const weaponTypes = useMemo(
    () =>
      isStepTwo
        ? []
        : deriveWeaponTypeFrames(scopedBaselineMatches, snapshots, weapons),
    [isStepTwo, scopedBaselineMatches, snapshots, weapons],
  );

  const matchSeries = useMemo(() => {
    if (!isStepTwo) {
      return {
        points: [] as MatchPoint[],
        summary: undefined,
      };
    }
    return generateMatchSeries(
      gearFilters.filteredMatches,
      customTime,
      gameMode,
    );
  }, [isStepTwo, gearFilters.filteredMatches, customTime, gameMode]);

  const applyLaunchpadGear = useCallback(
    (filters: GearFilterSelection) => {
      setLastFunnelOrigin(null);
      updateSearchParams((next) => {
        next.delete(VIEW_ALL_PARAM);
        writeGearFilters(next, filters);
        writeMetricsWeaponFrameSelection(
          next,
          EMPTY_METRICS_WEAPON_FRAME_SELECTION,
        );
      });
    },
    [updateSearchParams],
  );

  const openBaselineMetrics = useCallback(() => {
    setLastFunnelOrigin(null);
    updateSearchParams((next) => {
      next.set(VIEW_ALL_PARAM, 'all');
      writeGearFilters(next, {});
      writeMetricsWeaponFrameSelection(
        next,
        EMPTY_METRICS_WEAPON_FRAME_SELECTION,
      );
    });
  }, [updateSearchParams]);

  const returnToLaunchpad = useCallback(
    (origin?: MetricsWeaponFrameSelection | null) => {
      updateSearchParams((next) => {
        next.delete(VIEW_ALL_PARAM);
        writeGearFilters(next, {});
        writeMetricsWeaponFrameSelection(
          next,
          origin ?? EMPTY_METRICS_WEAPON_FRAME_SELECTION,
        );
      });
    },
    [updateSearchParams],
  );

  const selectWeaponFrame = useCallback(
    (selection: MetricsWeaponFrameSelection) => {
      updateSearchParams((next) => {
        next.delete(VIEW_ALL_PARAM);
        writeGearFilters(next, {});
        writeMetricsWeaponFrameSelection(next, selection);
      });
    },
    [updateSearchParams],
  );

  const handleSelectFunnelGun = useCallback(
    (gun: WeaponFrameGun, origin: MetricsWeaponFrameSelection) => {
      if (!gun.itemHash) return;
      setLastFunnelOrigin(origin);
      updateSearchParams((next) => {
        next.delete(VIEW_ALL_PARAM);
        writeGearFilters(next, { [gun.slot]: gun.itemHash });
        writeMetricsWeaponFrameSelection(
          next,
          EMPTY_METRICS_WEAPON_FRAME_SELECTION,
        );
      });
    },
    [updateSearchParams],
  );

  const resetMatchFilters = useCallback(() => {
    setLastFunnelOrigin(null);
    updateSearchParams((next) => {
      next.delete(VIEW_ALL_PARAM);
      writeMetricsTimeFilter(next, DEFAULT_METRICS_TIME);
      writeMetricsGameModeFilter(next, DEFAULT_METRICS_MODE);
      writeGearFilters(next, {});
      writeMetricsWeaponFrameSelection(
        next,
        EMPTY_METRICS_WEAPON_FRAME_SELECTION,
      );
    });
  }, [updateSearchParams]);

  const handleExpandTimeWindow = useCallback(() => {
    setTime('all-time');
  }, [setTime]);

  const handleExpandGameMode = useCallback(() => {
    setGameMode('allGameModes');
  }, [setGameMode]);

  const canExpandTimeWindow = time !== 'all-time';
  const canExpandGameMode = gameMode !== 'allGameModes';
  const expandTimeWindowAction = canExpandTimeWindow
    ? handleExpandTimeWindow
    : undefined;
  const expandGameModeAction = canExpandGameMode
    ? handleExpandGameMode
    : undefined;

  const hasAnyShareableFilter =
    hasActiveUrlFilter ||
    gearFilters.hasActiveFilter ||
    showBaseline ||
    Boolean(weaponFrameSelection.weaponType);
  const shareUrl = useMemo(() => {
    const shareSearch = buildCharacterMetricsShareSearch({
      time,
      gameMode,
      gearFilters: gearFilters.filters,
      mapFilters,
      weaponFrameSelection,
      showBaseline,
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
    showBaseline,
    time,
    userId,
    weaponFrameSelection,
  ]);

  const loadoutBasePath = `/profile/${userId}/c/${characterId}/loadouts`;
  const matchingLoadoutsHref = useMemo(
    () =>
      `${loadoutBasePath}${buildGearHandoffSearch({
        mode: gameMode,
        minimum: 0,
        gear: gearFilters.filters,
        breakdown: gearFilters.hasActiveFilter
          ? undefined
          : weaponFrameSelection,
      })}`,
    [
      gameMode,
      gearFilters.filters,
      gearFilters.hasActiveFilter,
      loadoutBasePath,
      weaponFrameSelection,
    ],
  );

  return (
    <div className="flex w-full max-w-full flex-col gap-6 overflow-hidden">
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
        {!error && (loadoutFiltersEnabled || matches.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:shrink-0">
            {loadoutFiltersEnabled && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-9"
              >
                <Link to={matchingLoadoutsHref}>View matching Loadouts</Link>
              </Button>
            )}
            {matches.length > 0 && (
              <ShareLinkButton
                shareUrl={shareUrl}
                tooltip={
                  hasAnyShareableFilter
                    ? 'Copy shareable link with active filters'
                    : 'Copy shareable metrics link'
                }
              />
            )}
          </div>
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
            <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
              <GameModeTabs
                mode={gameMode}
                onModeChange={setGameMode}
                className="lg:flex-1"
              />
              <DateRangePicker
                value={time}
                onValueChange={setTime}
                className="w-full lg:w-auto"
              />
            </div>
            {isStepTwo && (
              <CharacterMetricsStepTwoToolbar
                gearFilters={gearFilters}
                matchedCount={matchSeries.points.length}
                totalCount={scopedBaselineMatches.length}
                lastFunnelOrigin={lastFunnelOrigin}
                onReturnToLaunchpad={returnToLaunchpad}
              />
            )}
          </div>

          {!isStepTwo && scopedBaselineMatches.length === 0 && (
            <CharacterMetricsWindowEmptyState
              onExpandTimeWindow={expandTimeWindowAction}
              onExpandGameMode={expandGameModeAction}
            />
          )}
          {!isStepTwo && scopedBaselineMatches.length > 0 && (
            <div className="flex flex-col gap-6">
              <MetricsGearLaunchpad
                key={characterId}
                options={gearFilters.options}
                totalScopedMatches={scopedBaselineMatches.length}
                preview={gearFilters.previewFilters}
                onApplyFilters={applyLaunchpadGear}
                onViewAllMatches={openBaselineMetrics}
              />
              <MetricsWeaponFunnel
                types={weaponTypes}
                selection={weaponFrameSelection}
                onChange={selectWeaponFrame}
                onSelectGun={handleSelectFunnelGun}
              />
            </div>
          )}
          {isStepTwo && (
            <CharacterMetricsStepTwoBody
              matches={matches}
              snapshots={snapshots}
              weapons={weapons}
              hasWeaponTelemetry={hasWeaponTelemetry}
              customTime={customTime}
              gameMode={gameMode}
              gearFilters={gearFilters}
              matchSeries={matchSeries}
              frameComparisonKey={frameComparisonKey}
              onFrameComparisonKeyChange={setFrameComparisonKey}
              mapFilters={mapFilters}
              onMapFiltersChange={setMapFilters}
              loadoutBasePath={loadoutBasePath}
              onResetFilters={resetMatchFilters}
              onExpandTimeWindow={expandTimeWindowAction}
              onExpandGameMode={expandGameModeAction}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default CharacterMetrics;
