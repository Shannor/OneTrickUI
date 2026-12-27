import { ArrowRight, MapPin } from 'lucide-react';
import { Link } from 'react-router';
import { WinLossRecord } from '~/components/win-loss-record';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import {
  DEFAULT_THRESHOLDS,
  type MapFitIssue,
  type MapFitPivotSuggestion,
} from '~/lib/recommendations';
import { cn, setBungieUrl } from '~/lib/utils';
import { EXOTIC_TIER_TYPE, getWeaponRarityClass } from '~/lib/weapon-rarity';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';
import {
  type MetricsMapFitView,
  formatSignedKdDelta,
  formatSignedPctDelta,
  getSemanticDeltaClassName,
} from './insight-formatters';

const MIN_FRAME_MAP_MATCHES = DEFAULT_THRESHOLDS.minMapFitGearGames;
const MIN_MAP_FIT_GEAR_GAMES = DEFAULT_THRESHOLDS.minMapFitGearGames;

export interface MapFitCardProps {
  insight: MetricsMapFitView;
  compareFrames?: boolean;
  loadoutBasePath?: string;
  onApplyPivot?: (pivot: MapFitPivotSuggestion) => void;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

function getPivotRarityClassName(
  pivot: MapFitPivotSuggestion,
): string | undefined {
  if (pivot.kind === 'exoticArmor') {
    return getWeaponRarityClass({ tierType: EXOTIC_TIER_TYPE });
  }
  if (pivot.kind === 'weapon' && pivot.tierType) {
    return getWeaponRarityClass({ tierType: pivot.tierType });
  }
  return undefined;
}

function MapPivotRecommendation({
  pivot,
  location,
  loadoutBasePath,
  onApplyPivot,
  onPreviewLoadout,
}: {
  pivot: MapFitPivotSuggestion;
  location: string;
  loadoutBasePath?: string;
  onApplyPivot?: (pivot: MapFitPivotSuggestion) => void;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}) {
  const iconUrl = setBungieUrl(pivot.icon);
  const rarityClass = getPivotRarityClassName(pivot);
  const statsLabel = `${pivot.kd.toFixed(2)} K/D · ${pivot.winPct}% W (${pivot.games}m)`;

  if (pivot.kind === 'loadout' && onPreviewLoadout) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="text-muted-foreground">Try</span>
        <button
          type="button"
          onClick={() =>
            onPreviewLoadout({
              snapshotId: pivot.id,
              name: pivot.name,
              kd: pivot.kd,
              winPct: pivot.winPct,
              games: pivot.games,
              location,
            })
          }
          className="inline-flex items-center gap-1 font-sans font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{pivot.name}</span>
          <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        </button>
        <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
          {statsLabel}
        </span>
      </div>
    );
  }

  if (pivot.kind === 'loadout' && loadoutBasePath) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="text-muted-foreground">Try</span>
        <Link
          to={`${loadoutBasePath}/${pivot.id}`}
          className="inline-flex items-center gap-1 font-sans font-medium text-primary hover:underline"
        >
          <span>{pivot.name}</span>
          <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
        </Link>
        <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
          {statsLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="text-muted-foreground">Try</span>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        {iconUrl && (
          <img
            src={iconUrl}
            alt=""
            className="h-4 w-4 shrink-0 rounded object-cover"
          />
        )}
        {onApplyPivot && pivot.kind !== 'loadout' ? (
          <button
            type="button"
            onClick={() => onApplyPivot(pivot)}
            className={cn(
              'inline-flex items-center gap-1 truncate font-sans font-semibold text-foreground transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              rarityClass,
            )}
          >
            <span className="truncate">{pivot.name}</span>
            <ArrowRight
              className="h-3 w-3 shrink-0 text-primary"
              aria-hidden="true"
            />
          </button>
        ) : (
          <span
            className={cn(
              'truncate font-sans font-semibold text-foreground',
              rarityClass,
            )}
          >
            {pivot.name}
          </span>
        )}
      </span>
      <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
        {statsLabel}
      </span>
    </div>
  );
}

function MapFitRow({
  issue,
  loadoutBasePath,
  onApplyPivot,
  onPreviewLoadout,
}: {
  issue: MapFitIssue;
  loadoutBasePath?: string;
  onApplyPivot?: (pivot: MapFitPivotSuggestion) => void;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}) {
  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-sans text-sm font-semibold text-foreground">
            {issue.location}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {issue.gearGames}m
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs tabular-nums">
          <span className="font-semibold text-foreground">
            {issue.gearKd.toFixed(2)} K/D
          </span>
          <span
            className={cn(
              'font-semibold',
              getSemanticDeltaClassName(issue.kdDelta),
            )}
          >
            ({formatSignedKdDelta(issue.kdDelta)} vs baseline)
          </span>
          <WinLossRecord
            wins={issue.gearWins}
            losses={issue.gearLosses}
            className="text-xs"
          />
          {issue.winPctDelta !== 0 && (
            <span
              className={cn(
                'font-medium',
                getSemanticDeltaClassName(issue.winPctDelta),
              )}
            >
              {formatSignedPctDelta(issue.winPctDelta)} W
            </span>
          )}
        </div>
      </div>

      {issue.pivot ? (
        <MapPivotRecommendation
          pivot={issue.pivot}
          location={issue.location}
          loadoutBasePath={loadoutBasePath}
          onApplyPivot={onApplyPivot}
          onPreviewLoadout={onPreviewLoadout}
        />
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          Below your {issue.baselineKd.toFixed(2)} K/D map baseline (
          {issue.baselineWinPct}% W across {issue.baselineGames}m).
        </p>
      )}
    </div>
  );
}

export function MapFitCard({
  insight,
  compareFrames,
  loadoutBasePath,
  onApplyPivot,
  onPreviewLoadout,
}: MapFitCardProps) {
  return (
    <AnchorInsightCardFrame
      title="Map Fit & Pivot Suggestions"
      subtitle={
        compareFrames
          ? `Maps where ${insight.anchorLabel} trails other archetypes`
          : `Maps where ${insight.anchorLabel} trails your character baseline`
      }
      tooltip={
        compareFrames
          ? `Compares maps with ${MIN_FRAME_MAP_MATCHES}+ matches on the selected frame against matches with other recorded frames under the same gear filters.`
          : `Highlights maps with ${MIN_MAP_FIT_GEAR_GAMES}+ matches where your active gear significantly trails your overall K/D or win rate on that map, paired with your strongest alternative.`
      }
      icon={MapPin}
      tone="warning"
    >
      {insight.maps.map((issue) => (
        <MapFitRow
          key={issue.location}
          issue={issue}
          loadoutBasePath={loadoutBasePath}
          onApplyPivot={onApplyPivot}
          onPreviewLoadout={onPreviewLoadout}
        />
      ))}
    </AnchorInsightCardFrame>
  );
}
