import { useCallback, useMemo } from 'react';
import type { GameMode } from '~/api';
import type {
  MapTelemetryFilterState,
  MapTelemetryFilterUpdater,
} from '~/charts/map-telemetry/map-telemetry-types';
import {
  type SearchParamMutator,
  useSearchParamUpdater,
} from '~/hooks/use-search-param-updater';
import type { CustomTimeWindow, TimeWindow } from '~/lib/metrics';
import {
  DEFAULT_METRICS_MODE,
  DEFAULT_METRICS_TIME,
  hasActiveMapTelemetryFilter,
  parseMapTelemetryFilters,
  parseMetricsGameModeFilter,
  parseMetricsTimeFilter,
  writeMapTelemetryFilters,
  writeMetricsGameModeFilter,
  writeMetricsTimeFilter,
} from '~/lib/metrics-url-filters';

export interface MetricsUrlFiltersState {
  searchParams: URLSearchParams;
  updateSearchParams: SearchParamMutator;
  time: TimeWindow | CustomTimeWindow;
  setTime: (nextTime: TimeWindow | CustomTimeWindow) => void;
  gameMode: GameMode;
  setGameMode: (nextMode: GameMode) => void;
  mapFilters: MapTelemetryFilterState;
  setMapFilters: (nextMapFilters: MapTelemetryFilterUpdater) => void;
  hasActiveUrlFilter: boolean;
}

export function useMetricsUrlFilters(): MetricsUrlFiltersState {
  const { searchParams, updateSearchParams } = useSearchParamUpdater();

  const time = useMemo(
    () => parseMetricsTimeFilter(searchParams),
    [searchParams],
  );
  const gameMode = useMemo(
    () => parseMetricsGameModeFilter(searchParams),
    [searchParams],
  );
  const mapFilters = useMemo(
    () => parseMapTelemetryFilters(searchParams),
    [searchParams],
  );

  const setTime = useCallback(
    (nextTime: TimeWindow | CustomTimeWindow) => {
      updateSearchParams((next) => writeMetricsTimeFilter(next, nextTime));
    },
    [updateSearchParams],
  );

  const setGameMode = useCallback(
    (nextMode: GameMode) => {
      updateSearchParams((next) => writeMetricsGameModeFilter(next, nextMode));
    },
    [updateSearchParams],
  );

  const setMapFilters = useCallback(
    (nextMapFilters: MapTelemetryFilterUpdater) => {
      updateSearchParams((next) => {
        const resolved =
          typeof nextMapFilters === 'function'
            ? nextMapFilters(parseMapTelemetryFilters(next))
            : nextMapFilters;
        writeMapTelemetryFilters(next, resolved);
      });
    },
    [updateSearchParams],
  );

  const hasActiveUrlFilter =
    time !== DEFAULT_METRICS_TIME ||
    gameMode !== DEFAULT_METRICS_MODE ||
    hasActiveMapTelemetryFilter(mapFilters);

  return useMemo(
    () => ({
      searchParams,
      updateSearchParams,
      time,
      setTime,
      gameMode,
      setGameMode,
      mapFilters,
      setMapFilters,
      hasActiveUrlFilter,
    }),
    [
      searchParams,
      updateSearchParams,
      time,
      setTime,
      gameMode,
      setGameMode,
      mapFilters,
      setMapFilters,
      hasActiveUrlFilter,
    ],
  );
}
