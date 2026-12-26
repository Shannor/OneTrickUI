import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import type { LoadoutPreviewTarget } from '~/components/metrics-anchor-insights/loadout-preview-sheet';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  type MapTelemetryResult,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

import { MapSignalPill } from './map-signal-pill';

export interface MapMobileRowProps {
  map: MapTelemetryResult;
  showBestLoadout: boolean;
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapMobileRow({
  map,
  showBestLoadout,
  loadoutBasePath,
  onPreviewLoadout,
}: MapMobileRowProps) {
  return (
    <div className="flex flex-col gap-2.5 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground">
            {map.location}
          </span>
          {(map.signal === 'strong' || map.signal === 'swap') && (
            <MapSignalPill signal={map.signal} />
          )}
        </div>
        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
          {map.count} {map.count === 1 ? 'match' : 'matches'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-lg bg-secondary/25 px-3 py-2 tabular-nums">
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            K/D
          </span>
          <span
            className={cn(
              'text-sm font-bold',
              map.kd >= EVEN_KD_TARGET
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400',
            )}
          >
            {map.kd.toFixed(2)}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Efficiency
          </span>
          <span className="text-sm font-bold text-sky-600 dark:text-sky-400">
            {map.kda.toFixed(2)}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Win Rate
          </span>
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <span
              className={cn(
                'text-sm font-bold',
                map.winPct >= EVEN_WIN_RATE_PCT
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400',
              )}
            >
              {map.winPct}%
            </span>
            <WinLossRecord
              wins={map.wins}
              losses={map.loses}
              format="en-dash"
              className="whitespace-nowrap text-[11px]"
            />
          </div>
        </div>
      </div>

      <MapMobileRowFooter
        map={map}
        showBestLoadout={showBestLoadout}
        loadoutBasePath={loadoutBasePath}
        onPreviewLoadout={onPreviewLoadout}
      />
    </div>
  );
}

function MapMobileRowFooter({
  map,
  showBestLoadout,
  loadoutBasePath,
  onPreviewLoadout,
}: MapMobileRowProps) {
  if (!showBestLoadout) {
    return (
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Avg K / D / A</span>
        <span className="font-medium tabular-nums text-foreground/90">
          {map.avgKills.toFixed(1)} / {map.avgDeaths.toFixed(1)} /{' '}
          {map.avgAssists.toFixed(1)}
        </span>
      </div>
    );
  }

  if (!map.bestLoadout) return null;

  const loadoutLabel = (
    <>
      <span className="truncate">{map.bestLoadout.name}</span>
      <span
        className={cn(
          'shrink-0 font-semibold tabular-nums',
          map.bestLoadout.kd >= EVEN_KD_TARGET
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-red-600 dark:text-red-400',
        )}
      >
        ({map.bestLoadout.kd.toFixed(2)})
      </span>
    </>
  );

  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="shrink-0 text-muted-foreground">Top Loadout</span>
      {onPreviewLoadout && (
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
          className="inline-flex min-w-0 items-center gap-1 font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {loadoutLabel}
          <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      )}
      {!onPreviewLoadout && loadoutBasePath && (
        <Link
          to={`${loadoutBasePath}/${map.bestLoadout.snapshotId}`}
          className="inline-flex min-w-0 items-center gap-1 font-medium text-foreground hover:text-primary hover:underline"
        >
          {loadoutLabel}
          <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        </Link>
      )}
      {!onPreviewLoadout && !loadoutBasePath && (
        <span className="inline-flex min-w-0 items-center gap-1 font-medium text-foreground">
          {loadoutLabel}
        </span>
      )}
    </div>
  );
}

export interface MapMobileListProps {
  rows: MapTelemetryResult[];
  showBestLoadout: boolean;
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapMobileList({
  rows,
  showBestLoadout,
  loadoutBasePath,
  onPreviewLoadout,
}: MapMobileListProps) {
  return (
    <div className="flex flex-col divide-y divide-border/60 px-4 xl:hidden">
      {rows.map((map) => (
        <MapMobileRow
          key={map.location}
          map={map}
          showBestLoadout={showBestLoadout}
          loadoutBasePath={loadoutBasePath}
          onPreviewLoadout={onPreviewLoadout}
        />
      ))}
    </div>
  );
}
