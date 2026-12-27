import { useCallback, useMemo, useState } from 'react';
import type {
  GameMode,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { MapTelemetryPanel } from '~/charts/map-telemetry';
import type {
  MapTelemetryFilterState,
  MapTelemetryFilterUpdater,
} from '~/charts/map-telemetry/map-telemetry-types';
import { ProfileMetricsTrendPanel } from '~/charts/metrics-trend';
import { Empty } from '~/components/empty';
import {
  LoadoutPreviewContainer,
  MetricsAnchorInsights,
} from '~/components/metrics-anchor-insights';
import { Button } from '~/components/ui/button';
import { useAnchorRecommendations } from '~/hooks/use-anchor-recommendations';
import type { MetricsGearFiltersState } from '~/hooks/use-metrics-gear-filters';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearFrameFilter,
  getGearFrameFilters,
} from '~/lib/gear-filters';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import {
  type CustomTimeWindow,
  type MatchPoint,
  type TelemetrySummary,
  generateMapTelemetry,
} from '~/lib/metrics';
import { buildTelemetryKillBreakdown } from '~/lib/metrics-gear-filters';
import type {
  AnchorWeaponSlot,
  MapFitPivotSuggestion,
} from '~/lib/recommendations';

interface ActiveFrameComparison extends GearFrameFilter {
  slotLabel?: string;
  name: string;
}

function deriveFrameComparisons(
  filters: GearFilterSelection,
  options: GearFilterOptions,
): ActiveFrameComparison[] {
  return getGearFrameFilters(filters).flatMap((frame) => {
    const slot = frame.slot;
    const slotOptions = slot ? options[slot].frames : options.intrinsicFrames;
    const item = slotOptions?.find(({ value }) => value === frame.hash);
    if (!item) return [];
    const slotLabel = slot ? GEAR_WEAPON_SLOT_LABELS[slot] : undefined;
    return [
      {
        ...frame,
        slotLabel,
        name: slotLabel ? `${slotLabel} · ${item.label}` : item.label,
      },
    ];
  });
}

function applyMapFitPivot(
  pivot: MapFitPivotSuggestion,
  actions: Pick<
    MetricsGearFiltersState,
    'replaceGearFilters' | 'setIntrinsicFrame' | 'setSlotFrame'
  >,
) {
  if (pivot.kind === 'intrinsicFrame') {
    if (pivot.slot) {
      actions.setSlotFrame(pivot.slot, pivot.id);
      return;
    }
    actions.setIntrinsicFrame(pivot.id);
    return;
  }
  if (pivot.kind === 'exoticArmor') {
    actions.replaceGearFilters({ exoticArmor: pivot.id });
    return;
  }
  if (pivot.kind === 'weapon') {
    if (pivot.slot === 'kinetic') {
      actions.replaceGearFilters({ kinetic: pivot.id });
      return;
    }
    if (pivot.slot === 'energy') {
      actions.replaceGearFilters({ energy: pivot.id });
      return;
    }
    if (pivot.slot === 'power') {
      actions.replaceGearFilters({ power: pivot.id });
    }
    return;
  }
  if (pivot.kind === 'weaponType') {
    if (pivot.slot === 'kinetic') {
      actions.replaceGearFilters({ kineticType: pivot.id });
      return;
    }
    if (pivot.slot === 'energy') {
      actions.replaceGearFilters({ energyType: pivot.id });
      return;
    }
    if (pivot.slot === 'power') {
      actions.replaceGearFilters({ powerType: pivot.id });
    }
  }
}

function FrameComparisonSlotControl({
  comparisons,
  activeKey,
  onSelect,
}: {
  comparisons: readonly ActiveFrameComparison[];
  activeKey: GearFrameFilter['key'] | undefined;
  onSelect: (key: GearFrameFilter['key']) => void;
}) {
  if (comparisons.length <= 1) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Frame comparison slot"
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <span className="text-sm font-medium">Compare by slot</span>
      <div className="flex flex-wrap gap-1 rounded-lg border bg-secondary/40 p-1">
        {comparisons.map(({ key, slotLabel }) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={activeKey === key ? 'secondary' : 'ghost'}
            className="min-h-9"
            aria-pressed={activeKey === key}
            onClick={() => onSelect(key)}
          >
            {slotLabel}
          </Button>
        ))}
      </div>
    </div>
  );
}

export interface CharacterMetricsStepTwoBodyProps {
  matches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  hasWeaponTelemetry: boolean;
  customTime: CustomTimeWindow;
  gameMode: GameMode;
  gearFilters: MetricsGearFiltersState;
  matchSeries: {
    points: MatchPoint[];
    summary: TelemetrySummary | undefined;
  };
  frameComparisonKey: GearFrameFilter['key'] | undefined;
  onFrameComparisonKeyChange: (key: GearFrameFilter['key']) => void;
  mapFilters: MapTelemetryFilterState;
  onMapFiltersChange: (nextMapFilters: MapTelemetryFilterUpdater) => void;
  loadoutBasePath: string;
  onResetFilters: () => void;
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function CharacterMetricsStepTwoBody({
  matches,
  snapshots,
  weapons,
  hasWeaponTelemetry,
  customTime,
  gameMode,
  gearFilters,
  matchSeries,
  frameComparisonKey,
  onFrameComparisonKeyChange,
  mapFilters,
  onMapFiltersChange,
  loadoutBasePath,
  onResetFilters,
  onExpandTimeWindow,
  onExpandGameMode,
}: CharacterMetricsStepTwoBodyProps) {
  const [previewTarget, setPreviewTarget] =
    useState<LoadoutPreviewTarget | null>(null);

  const frameComparisons = useMemo(
    () => deriveFrameComparisons(gearFilters.filters, gearFilters.options),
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

  const mapData = useMemo(
    () =>
      generateMapTelemetry(
        gearFilters.filteredMatches,
        customTime,
        gameMode,
        snapshots,
      ),
    [gearFilters.filteredMatches, customTime, gameMode, snapshots],
  );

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
      applyMapFitPivot(pivot, {
        replaceGearFilters,
        setIntrinsicFrame,
        setSlotFrame,
      });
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

  const hasMatchFilters =
    gearFilters.hasActiveFilter ||
    Boolean(onExpandTimeWindow) ||
    Boolean(onExpandGameMode);
  const mapDescription = gearFilters.hasActiveFilter
    ? 'Strong vs. swap-candidate maps for your active gear filter, paired with your top-performing build on each map.'
    : 'Strong vs. swap-candidate maps across all recorded loadouts, paired with your top-performing build on each map.';

  return (
    <>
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
                onClick={onResetFilters}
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
              frameComparisons.length > 1 ? (
                <FrameComparisonSlotControl
                  comparisons={frameComparisons}
                  activeKey={frameComparison?.key}
                  onSelect={onFrameComparisonKeyChange}
                />
              ) : undefined
            }
            rollComparison={rollComparison}
            selectedRollKey={gearFilters.filters.weaponRoll}
            loadoutBasePath={loadoutBasePath}
            onSelectPartner={handleSelectPartner}
            onSelectExoticArmor={gearFilters.setExoticArmor}
            onApplyMapPivot={handleApplyMapPivot}
            onPreviewLoadout={setPreviewTarget}
            onSelectRoll={gearFilters.setWeaponRoll}
            onExpandTimeWindow={onExpandTimeWindow}
            onExpandGameMode={onExpandGameMode}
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
            onFilterStateChange={onMapFiltersChange}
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
    </>
  );
}
