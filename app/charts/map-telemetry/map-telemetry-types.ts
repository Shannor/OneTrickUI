import {
  MIN_MAP_SAMPLE_FOR_SIGNAL,
  type MapTelemetryResult,
} from '~/lib/metrics';

export type MapFilterTab = 'all' | 'strong' | 'swap' | 'multi';
export type MapSortKey = 'count' | 'winPct' | 'kd' | 'kda';
export type MapSortDirection = 'desc' | 'asc';

export interface MapTelemetryFilterState {
  filter: MapFilterTab;
  sortBy: MapSortKey;
  sortDir: MapSortDirection;
  searchQuery: string;
}

export type MapTelemetryFilterUpdater =
  | MapTelemetryFilterState
  | ((current: MapTelemetryFilterState) => MapTelemetryFilterState);

export const DEFAULT_MAP_FILTER: MapFilterTab = 'all';
export const DEFAULT_MAP_SORT: MapSortKey = 'count';
export const DEFAULT_MAP_SORT_DIR: MapSortDirection = 'desc';

export const DEFAULT_MAP_TELEMETRY_FILTERS: MapTelemetryFilterState = {
  filter: DEFAULT_MAP_FILTER,
  sortBy: DEFAULT_MAP_SORT,
  sortDir: DEFAULT_MAP_SORT_DIR,
  searchQuery: '',
};

export interface MapFilterTabOption {
  key: MapFilterTab;
  label: string;
  mobileLabel: string;
}

export const MAP_PAGE_SIZE = 7;
export const MAX_STRONG_INSIGHT_MAPS = 4;
export const MAX_SWAP_INSIGHT_MAPS = 3;
export const RECOMMENDED_SWAP_LOADOUT_MIN_KD = 1.1;
export const KD_BULLET_MAX_SCALE = 3;

export function filterAndSortMaps(
  data: readonly MapTelemetryResult[],
  filter: MapFilterTab,
  searchQuery: string,
  sortBy: MapSortKey,
  sortDir: MapSortDirection = DEFAULT_MAP_SORT_DIR,
): MapTelemetryResult[] {
  const query = searchQuery.trim().toLowerCase();
  const direction = sortDir === 'asc' ? -1 : 1;

  return [...data]
    .filter((map) => {
      if (query && !map.location.toLowerCase().includes(query)) {
        return false;
      }
      if (filter === 'strong') return map.signal === 'strong';
      if (filter === 'swap') return map.signal === 'swap';
      if (filter === 'multi') return map.count >= MIN_MAP_SAMPLE_FOR_SIGNAL;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'kd') {
        return (
          (b.kd - a.kd) * direction ||
          b.count - a.count ||
          a.location.localeCompare(b.location)
        );
      }
      if (sortBy === 'kda') {
        return (
          (b.kda - a.kda) * direction ||
          b.count - a.count ||
          a.location.localeCompare(b.location)
        );
      }
      if (sortBy === 'winPct') {
        return (
          (b.winPct - a.winPct) * direction ||
          b.count - a.count ||
          a.location.localeCompare(b.location)
        );
      }
      return (
        (b.count - a.count) * direction ||
        b.kd - a.kd ||
        a.location.localeCompare(b.location)
      );
    });
}

export function buildMapFilterTabs(counts: {
  total: number;
  strong: number;
  swap: number;
  multi: number;
}): MapFilterTabOption[] {
  return [
    {
      key: 'all',
      label: `All (${counts.total})`,
      mobileLabel: `All (${counts.total})`,
    },
    {
      key: 'strong',
      label: `Strong (${counts.strong})`,
      mobileLabel: `Strong (${counts.strong})`,
    },
    {
      key: 'swap',
      label: `Swap Candidates (${counts.swap})`,
      mobileLabel: `Swap (${counts.swap})`,
    },
    {
      key: 'multi',
      label: `${MIN_MAP_SAMPLE_FOR_SIGNAL}+ Matches (${counts.multi})`,
      mobileLabel: `${MIN_MAP_SAMPLE_FOR_SIGNAL}+m (${counts.multi})`,
    },
  ];
}
