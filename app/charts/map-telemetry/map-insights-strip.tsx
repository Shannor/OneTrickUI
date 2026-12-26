import { ArrowRight, HelpCircle } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';
import type { LoadoutPreviewTarget } from '~/components/metrics-anchor-insights/loadout-preview-sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { WinLossRecord } from '~/components/win-loss-record';
import { EVEN_KD_TARGET, type MapTelemetryResult } from '~/lib/metrics';
import { cn } from '~/lib/utils';

import {
  MAX_STRONG_INSIGHT_MAPS,
  MAX_SWAP_INSIGHT_MAPS,
  RECOMMENDED_SWAP_LOADOUT_MIN_KD,
} from './map-telemetry-types';

export type MapCalloutTone = 'strong' | 'swap';

export interface MapInsightsCalloutProps {
  tone: MapCalloutTone;
  title: string;
  tooltip?: string;
  hasItems: boolean;
  emptyMessage: string;
  className?: string;
  children?: React.ReactNode;
}

export function MapInsightsCallout({
  tone,
  title,
  tooltip,
  hasItems,
  emptyMessage,
  className,
  children,
}: MapInsightsCalloutProps) {
  const isStrong = tone === 'strong';

  return (
    <div
      className={cn(
        'border-l-2 pl-3 lg:px-5 lg:py-3.5',
        isStrong ? 'border-emerald-500' : 'border-red-500',
        className,
      )}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'text-xs font-bold uppercase tracking-wider',
            isStrong
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400',
          )}
        >
          {title}
        </span>
        {tooltip && (
          <Tooltip>
            <TooltipTrigger
              aria-label={`About ${title}`}
              className="inline-flex h-11 w-11 -my-2.5 shrink-0 touch-manipulation items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:my-0 sm:h-6 sm:w-6"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs font-normal leading-relaxed">
              {tooltip}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      {hasItems ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground/90">
          {children}
        </div>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">{emptyMessage}</p>
      )}
    </div>
  );
}

export interface MapInsightItemProps {
  map: MapTelemetryResult;
  tone: MapCalloutTone;
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapInsightItem({
  map,
  tone,
  loadoutBasePath,
  onPreviewLoadout,
}: MapInsightItemProps) {
  let kdClassName = 'text-foreground';
  if (tone === 'strong') {
    kdClassName = 'text-emerald-600 dark:text-emerald-400';
  } else if (map.kd < EVEN_KD_TARGET) {
    kdClassName = 'text-red-600 dark:text-red-400';
  }

  const showSwapLink =
    tone === 'swap' &&
    Boolean(
      (onPreviewLoadout || loadoutBasePath) &&
      map.bestLoadout &&
      map.bestLoadout.kd >= RECOMMENDED_SWAP_LOADOUT_MIN_KD,
    );

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="font-semibold">{map.location}</span>
      <span className={cn('font-semibold tabular-nums', kdClassName)}>
        {map.kd.toFixed(2)}
      </span>
      <WinLossRecord wins={map.wins} losses={map.loses} />
      {showSwapLink && map.bestLoadout && onPreviewLoadout && (
        <button
          type="button"
          onClick={() =>
            onPreviewLoadout({
              location: map.location,
              pivot: {
                kind: 'loadout',
                id: map.bestLoadout!.snapshotId,
                name: map.bestLoadout!.name,
                kd: map.bestLoadout!.kd,
                winPct: map.bestLoadout!.winPct,
                games: map.bestLoadout!.count,
              },
            })
          }
          className="inline-flex items-center gap-0.5 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowRight className="h-3 w-3 shrink-0" />
          <span>Try {map.bestLoadout.name}</span>
        </button>
      )}
      {showSwapLink &&
        map.bestLoadout &&
        !onPreviewLoadout &&
        loadoutBasePath && (
          <Link
            to={`${loadoutBasePath}/${map.bestLoadout.snapshotId}`}
            className="inline-flex items-center gap-0.5 text-primary hover:underline"
          >
            <ArrowRight className="h-3 w-3 shrink-0" />
            <span>Try {map.bestLoadout.name}</span>
          </Link>
        )}
    </span>
  );
}

export interface MapInsightsStripProps {
  strongMaps: MapTelemetryResult[];
  swapMaps: MapTelemetryResult[];
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapInsightsStrip({
  strongMaps,
  swapMaps,
  loadoutBasePath,
  onPreviewLoadout,
}: MapInsightsStripProps) {
  if (strongMaps.length === 0 && swapMaps.length === 0) {
    return null;
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="grid grid-cols-1 gap-3.5 border-b border-border/80 bg-secondary/20 px-4 py-3.5 lg:grid-cols-2 lg:gap-0 lg:p-0">
        <MapInsightsCallout
          tone="strong"
          title="Strong Maps"
          tooltip="Maps with 2+ matches and strong K/D or win rate — keep this loadout equipped."
          hasItems={strongMaps.length > 0}
          emptyMessage="Play 2+ matches on a map with strong ratios to unlock keep-equipped signals."
          className="lg:border-r lg:border-r-border/70"
        >
          {strongMaps.slice(0, MAX_STRONG_INSIGHT_MAPS).map((map) => (
            <MapInsightItem key={map.location} map={map} tone="strong" />
          ))}
        </MapInsightsCallout>

        <MapInsightsCallout
          tone="swap"
          title="Swap Candidates"
          tooltip="Maps with 2+ matches and low K/D or win rate — consider swapping loadouts."
          hasItems={swapMaps.length > 0}
          emptyMessage="No multi-match problem maps flagged in this window."
        >
          {swapMaps.slice(0, MAX_SWAP_INSIGHT_MAPS).map((map) => (
            <MapInsightItem
              key={map.location}
              map={map}
              tone="swap"
              loadoutBasePath={loadoutBasePath}
              onPreviewLoadout={onPreviewLoadout}
            />
          ))}
        </MapInsightsCallout>
      </div>
    </TooltipProvider>
  );
}
