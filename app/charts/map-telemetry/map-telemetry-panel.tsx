import { useMemo, useState } from 'react';
import { Empty } from '~/components/empty';
import {
  LoadoutPreviewSheet,
  type LoadoutPreviewTarget,
} from '~/components/metrics-anchor-insights/loadout-preview-sheet';
import {
  MIN_MAP_SAMPLE_FOR_SIGNAL,
  type MapTelemetryResult,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

import { MapDesktopTable } from './map-desktop-table';
import {
  MapFilterToolbar,
  MapMobileFilterTabs,
  MapPaginationFooter,
} from './map-filter-toolbar';
import { MapInsightsStrip } from './map-insights-strip';
import { MapMobileList } from './map-mobile-list';
import {
  DEFAULT_MAP_SORT_DIR,
  DEFAULT_MAP_TELEMETRY_FILTERS,
  MAP_PAGE_SIZE,
  type MapFilterTab,
  type MapSortKey,
  type MapTelemetryFilterState,
  type MapTelemetryFilterUpdater,
  buildMapFilterTabs,
  filterAndSortMaps,
} from './map-telemetry-types';

export interface MapTelemetryPanelProps {
  data: MapTelemetryResult[];
  title?: string;
  description?: string;
  showBestLoadout?: boolean;
  loadoutBasePath?: string;
  enableLoadoutPreview?: boolean;
  className?: string;
  filterState?: MapTelemetryFilterState;
  onFilterStateChange?: (next: MapTelemetryFilterUpdater) => void;
}

export function MapTelemetryPanel({
  data,
  title = 'Map Telemetry & Swap Insights',
  description = 'Pinpoints strong maps to keep equipped vs. problem maps where swapping is recommended.',
  showBestLoadout = false,
  loadoutBasePath,
  enableLoadoutPreview = false,
  className,
  filterState,
  onFilterStateChange,
}: MapTelemetryPanelProps) {
  const [internalFilters, setInternalFilters] =
    useState<MapTelemetryFilterState>(DEFAULT_MAP_TELEMETRY_FILTERS);
  const [page, setPage] = useState(1);
  const [previewTarget, setPreviewTarget] =
    useState<LoadoutPreviewTarget | null>(null);
  const onPreviewLoadout =
    enableLoadoutPreview && loadoutBasePath ? setPreviewTarget : undefined;

  const activeFilters = filterState ?? internalFilters;
  const { filter, sortBy, sortDir, searchQuery } = activeFilters;

  const applyFilterUpdate = (
    updater: (current: MapTelemetryFilterState) => MapTelemetryFilterState,
  ) => {
    if (onFilterStateChange) {
      onFilterStateChange(updater);
    } else {
      setInternalFilters(updater);
    }
    setPage(1);
  };

  const handleFilterChange = (nextFilter: MapFilterTab) => {
    applyFilterUpdate((current) => ({ ...current, filter: nextFilter }));
  };

  const handleSortHeaderClick = (nextSort: MapSortKey) => {
    applyFilterUpdate((current) => {
      if (current.sortBy === nextSort) {
        return {
          ...current,
          sortDir: current.sortDir === 'desc' ? 'asc' : 'desc',
        };
      }
      return {
        ...current,
        sortBy: nextSort,
        sortDir: DEFAULT_MAP_SORT_DIR,
      };
    });
  };

  const handleSortSelectChange = (nextSort: MapSortKey) => {
    applyFilterUpdate((current) => ({
      ...current,
      sortBy: nextSort,
      sortDir: DEFAULT_MAP_SORT_DIR,
    }));
  };

  const handleSortDirToggle = () => {
    applyFilterUpdate((current) => ({
      ...current,
      sortDir: current.sortDir === 'desc' ? 'asc' : 'desc',
    }));
  };

  const handleSearchChange = (nextQuery: string) => {
    applyFilterUpdate((current) => ({ ...current, searchQuery: nextQuery }));
  };

  const strongMaps = useMemo(
    () =>
      [...data]
        .filter((map) => map.signal === 'strong')
        .sort((a, b) => b.kd - a.kd || b.count - a.count),
    [data],
  );

  const swapMaps = useMemo(
    () =>
      [...data]
        .filter((map) => map.signal === 'swap')
        .sort((a, b) => a.kd - b.kd || b.count - a.count),
    [data],
  );

  const multiCount = useMemo(
    () => data.filter((map) => map.count >= MIN_MAP_SAMPLE_FOR_SIGNAL).length,
    [data],
  );

  const filteredAndSorted = useMemo(
    () => filterAndSortMaps(data, filter, searchQuery, sortBy, sortDir),
    [data, filter, searchQuery, sortBy, sortDir],
  );

  if (data.length === 0) {
    return null;
  }

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSorted.length / MAP_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * MAP_PAGE_SIZE;
  const pagedRows = filteredAndSorted.slice(startIdx, startIdx + MAP_PAGE_SIZE);

  const filterTabs = buildMapFilterTabs({
    total: data.length,
    strong: strongMaps.length,
    swap: swapMaps.length,
    multi: multiCount,
  });

  return (
    <section
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-card',
        className,
      )}
    >
      <MapFilterToolbar
        title={title}
        description={description}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={handleSortSelectChange}
        onSortDirToggle={handleSortDirToggle}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        filter={filter}
        onFilterChange={handleFilterChange}
        filterTabs={filterTabs}
      />

      <MapInsightsStrip
        strongMaps={strongMaps}
        swapMaps={swapMaps}
        loadoutBasePath={loadoutBasePath}
        onPreviewLoadout={onPreviewLoadout}
      />

      <MapMobileFilterTabs
        filter={filter}
        onFilterChange={handleFilterChange}
        filterTabs={filterTabs}
      />

      {pagedRows.length > 0 ? (
        <>
          <MapDesktopTable
            rows={pagedRows}
            sortBy={sortBy}
            sortDir={sortDir}
            onSortChange={handleSortHeaderClick}
            showBestLoadout={showBestLoadout}
            loadoutBasePath={loadoutBasePath}
            onPreviewLoadout={onPreviewLoadout}
          />
          <MapMobileList
            rows={pagedRows}
            showBestLoadout={showBestLoadout}
            loadoutBasePath={loadoutBasePath}
            onPreviewLoadout={onPreviewLoadout}
          />
        </>
      ) : (
        <Empty
          variant="inline"
          title="No maps found"
          description="No maps match the current filter."
        />
      )}

      <MapPaginationFooter
        page={safePage}
        totalPages={totalPages}
        pageSize={MAP_PAGE_SIZE}
        totalItems={filteredAndSorted.length}
        onPageChange={setPage}
      />

      {enableLoadoutPreview && previewTarget && (
        <LoadoutPreviewSheet
          target={previewTarget}
          loadoutBasePath={loadoutBasePath}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </section>
  );
}
