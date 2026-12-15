import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import {
  type MetricsGearFilterOptions,
  type MetricsGearFilterSelection,
  extractMetricsGearFilterOptions,
  filterTelemetryMatchesByGear,
  getScopedMetricsGearFilterOptions,
  hasActiveMetricsGearFilter,
  parseMetricsGearFilters,
} from '~/lib/metrics-gear-filters';
import {
  METRICS_ENERGY_PARAM,
  METRICS_ENERGY_TYPE_PARAM,
  METRICS_EXOTIC_ARMOR_PARAM,
  METRICS_KINETIC_PARAM,
  METRICS_KINETIC_TYPE_PARAM,
} from '~/lib/query-params';

export interface UseMetricsGearFiltersOptions {
  matches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
}

export interface MetricsGearFiltersState {
  options: MetricsGearFilterOptions;
  filters: MetricsGearFilterSelection;
  hasActiveFilter: boolean;
  filteredMatches: TelemetryMatch[];
  setKinetic: (itemHash: string) => void;
  setKineticType: (typeName: string) => void;
  clearKinetic: () => void;
  setEnergy: (itemHash: string) => void;
  setEnergyType: (typeName: string) => void;
  clearEnergy: () => void;
  setExoticArmor: (itemHash: string) => void;
  clearGearFilters: () => void;
}

export function useMetricsGearFilters({
  matches,
  snapshots,
  weapons,
}: UseMetricsGearFiltersOptions): MetricsGearFiltersState {
  const [searchParams, setSearchParams] = useSearchParams();

  const allOptions = useMemo(
    () => extractMetricsGearFilterOptions(matches, snapshots, weapons),
    [matches, snapshots, weapons],
  );

  const filters = useMemo(
    () => parseMetricsGearFilters(searchParams, allOptions),
    [searchParams, allOptions],
  );

  const options = useMemo(
    () =>
      getScopedMetricsGearFilterOptions(
        matches,
        snapshots,
        weapons,
        filters,
        allOptions,
      ),
    [allOptions, filters, matches, snapshots, weapons],
  );

  const hasActiveFilter = hasActiveMetricsGearFilter(filters);

  const filteredMatches = useMemo(
    () => filterTelemetryMatchesByGear(matches, snapshots, weapons, filters),
    [matches, snapshots, weapons, filters],
  );

  const setExclusiveParam = useCallback(
    (setKey: string, clearKey: string, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(clearKey);
          if (value) {
            next.set(setKey, value);
          } else {
            next.delete(setKey);
          }
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setSearchParams],
  );

  const setKinetic = useCallback(
    (itemHash: string) =>
      setExclusiveParam(
        METRICS_KINETIC_PARAM,
        METRICS_KINETIC_TYPE_PARAM,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setKineticType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        METRICS_KINETIC_TYPE_PARAM,
        METRICS_KINETIC_PARAM,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearKinetic = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(METRICS_KINETIC_PARAM);
        next.delete(METRICS_KINETIC_TYPE_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [setSearchParams]);

  const setEnergy = useCallback(
    (itemHash: string) =>
      setExclusiveParam(
        METRICS_ENERGY_PARAM,
        METRICS_ENERGY_TYPE_PARAM,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setEnergyType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        METRICS_ENERGY_TYPE_PARAM,
        METRICS_ENERGY_PARAM,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearEnergy = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(METRICS_ENERGY_PARAM);
        next.delete(METRICS_ENERGY_TYPE_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [setSearchParams]);

  const setExoticArmor = useCallback(
    (itemHash: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (itemHash) {
            next.set(METRICS_EXOTIC_ARMOR_PARAM, itemHash);
          } else {
            next.delete(METRICS_EXOTIC_ARMOR_PARAM);
          }
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setSearchParams],
  );

  const clearGearFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(METRICS_KINETIC_PARAM);
        next.delete(METRICS_KINETIC_TYPE_PARAM);
        next.delete(METRICS_ENERGY_PARAM);
        next.delete(METRICS_ENERGY_TYPE_PARAM);
        next.delete(METRICS_EXOTIC_ARMOR_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [setSearchParams]);

  return useMemo(
    () => ({
      options,
      filters,
      hasActiveFilter,
      filteredMatches,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setExoticArmor,
      clearGearFilters,
    }),
    [
      options,
      filters,
      hasActiveFilter,
      filteredMatches,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setExoticArmor,
      clearGearFilters,
    ],
  );
}
