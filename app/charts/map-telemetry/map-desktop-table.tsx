import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import { Link } from 'react-router';
import type { LoadoutPreviewTarget } from '~/components/metrics-anchor-insights/loadout-preview-sheet';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  type MapTelemetryResult,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

import { KdBulletBar, MapSignalPill, WinRateBar } from './map-signal-pill';
import {
  DEFAULT_MAP_SORT_DIR,
  type MapSortDirection,
  type MapSortKey,
} from './map-telemetry-types';

function getColumnAriaSort(
  sortKey: MapSortKey,
  activeSortKey: MapSortKey,
  sortDir: MapSortDirection,
): 'ascending' | 'descending' | 'none' {
  if (activeSortKey !== sortKey) {
    return 'none';
  }
  return sortDir === 'asc' ? 'ascending' : 'descending';
}

function SortDirectionIcon({
  active,
  sortDir,
}: {
  active: boolean;
  sortDir: MapSortDirection;
}) {
  if (!active) {
    return (
      <ChevronsUpDown
        className="h-3 w-3 opacity-40 transition-opacity group-hover:opacity-100"
        aria-hidden="true"
      />
    );
  }
  if (sortDir === 'asc') {
    return <ChevronUp className="h-3 w-3" aria-hidden="true" />;
  }
  return <ChevronDown className="h-3 w-3" aria-hidden="true" />;
}

export interface SortableColumnHeaderProps {
  label: string;
  sortKey: MapSortKey;
  activeSortKey: MapSortKey;
  sortDir?: MapSortDirection;
  onSortChange: (key: MapSortKey) => void;
}

export function SortableColumnHeader({
  label,
  sortKey,
  activeSortKey,
  sortDir = DEFAULT_MAP_SORT_DIR,
  onSortChange,
}: SortableColumnHeaderProps) {
  const active = activeSortKey === sortKey;

  return (
    <button
      type="button"
      onClick={() => onSortChange(sortKey)}
      className={cn(
        'group inline-flex items-center gap-1 uppercase tracking-wider transition-colors',
        active
          ? 'font-bold text-foreground'
          : 'font-semibold text-muted-foreground hover:text-foreground',
      )}
    >
      <span>{label}</span>
      <SortDirectionIcon active={active} sortDir={sortDir} />
    </button>
  );
}

export interface MapTrailingCellProps {
  map: MapTelemetryResult;
  showBestLoadout: boolean;
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapTrailingCell({
  map,
  showBestLoadout,
  loadoutBasePath,
  onPreviewLoadout,
}: MapTrailingCellProps) {
  if (!showBestLoadout) {
    return (
      <span className="text-muted-foreground">
        {map.avgKills.toFixed(1)} / {map.avgDeaths.toFixed(1)} /{' '}
        {map.avgAssists.toFixed(1)}
      </span>
    );
  }

  if (!map.bestLoadout) {
    return <span className="text-muted-foreground">Unlinked match</span>;
  }

  if (!onPreviewLoadout && !loadoutBasePath) {
    return (
      <span>
        {map.bestLoadout.name} ({map.bestLoadout.kd.toFixed(2)})
      </span>
    );
  }

  const best = map.bestLoadout;

  if (onPreviewLoadout) {
    return (
      <button
        type="button"
        onClick={() =>
          onPreviewLoadout({
            location: map.location,
            pivot: {
              kind: 'loadout',
              id: best.snapshotId,
              name: best.name,
              kd: best.kd,
              winPct: best.winPct,
              games: best.count,
            },
          })
        }
        className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="max-w-44 truncate">{best.name}</span>
        <span
          className={cn(
            'font-semibold',
            best.kd >= EVEN_KD_TARGET
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400',
          )}
        >
          ({best.kd.toFixed(2)})
        </span>
      </button>
    );
  }

  return (
    <Link
      to={`${loadoutBasePath}/${best.snapshotId}`}
      className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary hover:underline"
    >
      <span className="max-w-44 truncate">{best.name}</span>
      <span
        className={cn(
          'font-semibold',
          best.kd >= EVEN_KD_TARGET
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-red-600 dark:text-red-400',
        )}
      >
        ({best.kd.toFixed(2)})
      </span>
    </Link>
  );
}

export interface MapDesktopTableProps {
  rows: MapTelemetryResult[];
  sortBy: MapSortKey;
  sortDir?: MapSortDirection;
  onSortChange: (key: MapSortKey) => void;
  showBestLoadout: boolean;
  loadoutBasePath?: string;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
}

export function MapDesktopTable({
  rows,
  sortBy,
  sortDir = DEFAULT_MAP_SORT_DIR,
  onSortChange,
  showBestLoadout,
  loadoutBasePath,
  onPreviewLoadout,
}: MapDesktopTableProps) {
  return (
    <div className="hidden overflow-x-auto xl:block">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs">
            <th className="whitespace-nowrap px-5 py-2.5 font-semibold uppercase tracking-wider text-muted-foreground">
              Map
            </th>
            <th className="whitespace-nowrap px-3 py-2.5 font-semibold uppercase tracking-wider text-muted-foreground">
              Signal
            </th>
            <th
              aria-sort={getColumnAriaSort('count', sortBy, sortDir)}
              className="whitespace-nowrap px-3 py-2.5"
            >
              <SortableColumnHeader
                label="Matches"
                sortKey="count"
                activeSortKey={sortBy}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th
              aria-sort={getColumnAriaSort('winPct', sortBy, sortDir)}
              className="whitespace-nowrap px-3 py-2.5"
            >
              <SortableColumnHeader
                label="Win Rate"
                sortKey="winPct"
                activeSortKey={sortBy}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th
              aria-sort={getColumnAriaSort('kd', sortBy, sortDir)}
              className="whitespace-nowrap px-3 py-2.5"
            >
              <SortableColumnHeader
                label="K/D (vs 1.0 Target)"
                sortKey="kd"
                activeSortKey={sortBy}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th
              aria-sort={getColumnAriaSort('kda', sortBy, sortDir)}
              className="whitespace-nowrap px-3 py-2.5"
            >
              <SortableColumnHeader
                label="Efficiency"
                sortKey="kda"
                activeSortKey={sortBy}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </th>
            <th className="whitespace-nowrap px-5 py-2.5 font-semibold uppercase tracking-wider text-muted-foreground">
              {showBestLoadout ? 'Top Loadout on Map' : 'Avg K/D/A'}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50 tabular-nums">
          {rows.map((map) => (
            <tr
              key={map.location}
              className="transition-colors hover:bg-secondary/20"
            >
              <td className="px-5 py-2.5 font-semibold text-foreground">
                {map.location}
              </td>
              <td className="px-3 py-2.5">
                <MapSignalPill signal={map.signal} />
              </td>
              <td className="px-3 py-2.5 text-sm font-semibold tabular-nums text-foreground/90">
                {map.count}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <WinRateBar winPct={map.winPct} />
                  <span
                    className={cn(
                      'w-11 text-sm font-bold tabular-nums',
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
                    className="whitespace-nowrap text-xs"
                  />
                </div>
              </td>
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <KdBulletBar kd={map.kd} />
                  <span
                    className={cn(
                      'text-sm font-bold tabular-nums',
                      map.kd >= EVEN_KD_TARGET
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400',
                    )}
                  >
                    {map.kd.toFixed(2)}
                  </span>
                </div>
              </td>
              <td className="px-3 py-2.5 text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
                {map.kda.toFixed(2)}
              </td>
              <td className="px-5 py-2.5 text-xs">
                <MapTrailingCell
                  map={map}
                  showBestLoadout={showBestLoadout}
                  loadoutBasePath={loadoutBasePath}
                  onPreviewLoadout={onPreviewLoadout}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
