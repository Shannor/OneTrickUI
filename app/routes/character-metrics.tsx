import { ArrowLeft, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  useFetcher,
} from 'react-router';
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
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import { ProfileMetricsTrendPanel } from '~/charts/metrics-trend';
import { Empty } from '~/components/empty';
import { GearFilterBar } from '~/components/gear-filters';
import { getGearChips } from '~/components/gear-filters/gear-filter-chips';
import { MetricsAnchorInsights } from '~/components/metrics-anchor-insights';
import { LoadoutPreviewSheet } from '~/components/metrics-anchor-insights/loadout-preview-sheet';
import { MetricsFilterBar } from '~/components/metrics-filter-bar';
import { MetricsGearLaunchpad } from '~/components/metrics-gear-launchpad';
import { MetricsWeaponFunnel } from '~/components/metrics-weapon-funnel';
import { ShareLinkButton } from '~/components/share-link-button';
import { TelemetryTruncationNotice } from '~/components/telemetry-truncation-notice';
import { Button } from '~/components/ui/button';
import { useAnchorRecommendations } from '~/hooks/use-anchor-recommendations';
import { useMetricsGearFilters } from '~/hooks/use-metrics-gear-filters';
import { useMetricsUrlFilters } from '~/hooks/use-metrics-url-filters';
import { useOptionalProfileData } from '~/hooks/use-route-loaders';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearFrameFilter,
  buildGearHandoffSearch,
  getGearFrameFilters,
  writeGearFilters,
} from '~/lib/gear-filters';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import {
  type MatchPoint,
  filterTelemetryMatches,
  generateMapTelemetry,
  generateMatchSeries,
} from '~/lib/metrics';
import { buildTelemetryKillBreakdown } from '~/lib/metrics-gear-filters';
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
import type {
  AnchorWeaponSlot,
  MapFitPivotSuggestion,
} from '~/lib/recommendations';
import { getSiteOrigin } from '~/lib/utils';
import type { loader as snapshotPreviewLoader } from '~/routes/snapshot-preview';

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

function ExtraGearFilterChips({
  filters,
  options,
  onRemove,
}: {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  onRemove: (next: Partial<GearFilterSelection>) => void;
}) {
  const extraChips = useMemo(
    () =>
      getGearChips(filters, options).filter((chip) => {
        if (chip.key === 'exoticArmor') {
          return !options.exoticArmor.some(
            (item) => item.value === filters.exoticArmor,
          );
        }
        if (
          chip.key === 'kinetic' ||
          chip.key === 'energy' ||
          chip.key === 'power'
        ) {
          const slotOptions = options[chip.key];
          if (slotOptions.weapons.length === 0) {
            return true;
          }
          const weaponHash = filters[chip.key];
          if (
            weaponHash &&
            !slotOptions.weapons.some((item) => item.value === weaponHash)
          ) {
            return true;
          }
          const typeValue = filters[`${chip.key}Type`];
          if (
            typeValue &&
            !slotOptions.weaponTypes.some((item) => item.value === typeValue)
          ) {
            return true;
          }
          return false;
        }
        return (
          chip.key === 'intrinsicFrame' ||
          chip.key === 'traitPerk' ||
          chip.key.endsWith('Frame')
        );
      }),
    [filters, options],
  );

  if (extraChips.length === 0) {
    return null;
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {extraChips.map(({ key, group, label, removeLabel, clear }) => (
        <Button
          key={key}
          type="button"
          size="sm"
          variant="outline"
          className="min-h-8 max-w-full gap-1.5 rounded-full border-primary/40 bg-primary/10 px-2.5 text-xs"
          aria-label={removeLabel ?? `Remove ${group} ${label}`}
          onClick={() => onRemove({ ...filters, ...clear })}
        >
          <span className="font-semibold text-primary">{group}</span>
          <span className="truncate">{label}</span>
          <X
            className="size-3 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      ))}
    </div>
  );
}

function LoadoutPreviewContainer({
  target,
  loadoutBasePath,
  onClose,
}: {
  target: LoadoutPreviewTarget;
  loadoutBasePath: string;
  onClose: () => void;
}) {
  const fetcher = useFetcher<typeof snapshotPreviewLoader>();
  const [startedSnapshotId, setStartedSnapshotId] = useState<string | null>(
    null,
  );

  if (startedSnapshotId !== target.snapshotId) {
    setStartedSnapshotId(target.snapshotId);
    queueMicrotask(() => {
      fetcher.load(`/resources/snapshots/${target.snapshotId}`);
    });
  }

  const loadedSnapshot =
    fetcher.data?.snapshot?.id === target.snapshotId
      ? (fetcher.data?.snapshot ?? null)
      : null;
  const error =
    !loadedSnapshot && fetcher.state === 'idle' && fetcher.data?.error
      ? fetcher.data.error
      : null;
  const loading = !loadedSnapshot && !error;

  return (
    <LoadoutPreviewSheet
      target={target}
      snapshot={loadedSnapshot}
      loading={loading}
      error={error}
      loadoutBasePath={loadoutBasePath}
      onRetry={() => fetcher.load(`/resources/snapshots/${target.snapshotId}`)}
      onClose={onClose}
    />
  );
}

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
    customTime,
    setTime,
    gameMode,
    setGameMode,
    mapFilters,
    setMapFilters,
    hasActiveUrlFilter,
  } = useMetricsUrlFilters(matches);

  const scopedBaselineMatches = useMemo(() => {
    return filterTelemetryMatches(customTime, matches, gameMode);
  }, [customTime, matches, gameMode]);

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
  const [previewTarget, setPreviewTarget] =
    useState<LoadoutPreviewTarget | null>(null);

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

  const applyGearFilters = useCallback(
    (filters: GearFilterSelection) => {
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

  const applyLaunchpadGear = useCallback(
    (filters: GearFilterSelection) => {
      setLastFunnelOrigin(null);
      applyGearFilters(filters);
    },
    [applyGearFilters],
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

  const mapData = useMemo(() => {
    if (!isStepTwo) {
      return [];
    }
    return generateMapTelemetry(
      gearFilters.filteredMatches,
      customTime,
      gameMode,
      snapshots,
    );
  }, [isStepTwo, gearFilters.filteredMatches, customTime, gameMode, snapshots]);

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
  const { anchorInsights, rollComparison } = useAnchorRecommendations({
    matches,
    snapshots,
    weapons,
    hasWeaponTelemetry,
    filters: gearFilters.filters,
    timeWindow: customTime,
    gameMode,
    frameComparison,
  });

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
        {!error && (loadoutFiltersEnabled || matches.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:shrink-0">
            {loadoutFiltersEnabled && (
              <Button asChild variant="outline" size="sm" className="min-h-11 sm:min-h-9">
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
            <MetricsFilterBar
              time={time}
              onTimeChange={setTime}
              gameMode={gameMode}
              onGameModeChange={setGameMode}
              className="min-[360px]:grid min-[360px]:grid-cols-2 sm:flex"
            />
            {isStepTwo && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {lastFunnelOrigin?.frame && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-9 gap-1.5"
                      onClick={() => returnToLaunchpad(lastFunnelOrigin)}
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                      {lastFunnelOrigin.frame} guns
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-9 gap-1.5"
                    onClick={() => returnToLaunchpad()}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Back to Launchpad
                  </Button>
                </div>
                <GearFilterBar
                  options={gearFilters.options}
                  filters={gearFilters.filters}
                  onKineticChange={gearFilters.setKinetic}
                  onKineticTypeChange={gearFilters.setKineticType}
                  onClearKinetic={gearFilters.clearKinetic}
                  onEnergyChange={gearFilters.setEnergy}
                  onEnergyTypeChange={gearFilters.setEnergyType}
                  onClearEnergy={gearFilters.clearEnergy}
                  onPowerChange={gearFilters.setPower}
                  onPowerTypeChange={gearFilters.setPowerType}
                  onClearPower={gearFilters.clearPower}
                  onExoticArmorChange={gearFilters.setExoticArmor}
                  onTraitPerkChange={gearFilters.setTraitPerk}
                  showTraitPerk={false}
                  allowWeaponTypes={false}
                  onClearWeaponRoll={() => gearFilters.setWeaponRoll('')}
                  onClearFilters={gearFilters.clearGearFilters}
                  matchedCount={matchSeries.points.length}
                  totalCount={scopedBaselineMatches.length}
                />
                <ExtraGearFilterChips
                  filters={gearFilters.filters}
                  options={gearFilters.options}
                  onRemove={gearFilters.replaceGearFilters}
                />
              </div>
            )}
          </div>

          {!isStepTwo && scopedBaselineMatches.length === 0 && (
            <Empty
              title="No Matches in Selected Window"
              description="Try expanding your date range or switching game modes to browse gear and weapon metrics."
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {canExpandTimeWindow && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10 sm:min-h-9"
                    onClick={handleExpandTimeWindow}
                  >
                    Expand to All Time
                  </Button>
                )}
                {canExpandGameMode && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10 sm:min-h-9"
                    onClick={handleExpandGameMode}
                  >
                    Switch to All Modes
                  </Button>
                )}
              </div>
            </Empty>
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
          {isStepTwo && matchSeries.points.length === 0 && (
            <div className="flex flex-col gap-6">
              {rollComparison.status === 'ready' && (
                <MetricsAnchorInsights
                  rollComparison={rollComparison}
                  selectedRollKey={gearFilters.filters.weaponRoll}
                  loadoutBasePath={loadoutBasePath}
                  onSelectRoll={gearFilters.setWeaponRoll}
                />
              )}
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
          )}
          {isStepTwo && matchSeries.points.length > 0 && (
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
                onPreviewLoadout={setPreviewTarget}
                onSelectRoll={gearFilters.setWeaponRoll}
                onExpandTimeWindow={
                  canExpandTimeWindow ? handleExpandTimeWindow : undefined
                }
                onExpandGameMode={
                  canExpandGameMode ? handleExpandGameMode : undefined
                }
              />
              {matchSeries.summary && (
                <ProfileMetricsTrendPanel
                  points={matchSeries.points}
                  summary={matchSeries.summary}
                  resolveKillBreakdown={resolveKillBreakdown}
                  syncId="character-performance"
                />
              )}
              <MapTelemetryPanel
                data={mapData}
                title="All-Loadout Map Telemetry"
                description={mapDescription}
                showBestLoadout
                onPreviewLoadout={setPreviewTarget}
                loadoutBasePath={loadoutBasePath}
                filterState={mapFilters}
                onFilterStateChange={setMapFilters}
              />
            </div>
          )}
          {previewTarget && (
            <LoadoutPreviewContainer
              target={previewTarget}
              loadoutBasePath={loadoutBasePath}
              onClose={() => setPreviewTarget(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default CharacterMetrics;
