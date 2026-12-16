import { useCallback, useMemo, useRef } from 'react';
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
  METRICS_POWER_PARAM,
  METRICS_POWER_TYPE_PARAM,
  METRICS_TRAIT_PERK_PARAM,
  METRICS_WEAPON_ROLL_PARAM,
} from '~/lib/query-params';

export interface UseMetricsGearFiltersOptions {
  matches: readonly TelemetryMatch[];
  scopedMatches?: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
}

export interface MetricsGearFiltersState {
  options: MetricsGearFilterOptions;
  filters: MetricsGearFilterSelection;
  hasActiveFilter: boolean;
  filteredMatches: TelemetryMatch[];
  filteredMatchesWithoutRoll: TelemetryMatch[];
  setKinetic: (itemHash: string) => void;
  setKineticType: (typeName: string) => void;
  clearKinetic: () => void;
  setEnergy: (itemHash: string) => void;
  setEnergyType: (typeName: string) => void;
  clearEnergy: () => void;
  setPower: (itemHash: string) => void;
  setPowerType: (typeName: string) => void;
  clearPower: () => void;
  setExoticArmor: (itemHash: string) => void;
  setTraitPerk: (perkHash: string) => void;
  setWeaponRoll: (rollKey: string) => void;
  clearWeaponRoll: () => void;
  replaceGearFilters: (next: Partial<MetricsGearFilterSelection>) => void;
  clearGearFilters: () => void;
}

export function useMetricsGearFilters({
  matches,
  scopedMatches,
  snapshots,
  weapons,
}: UseMetricsGearFiltersOptions): MetricsGearFiltersState {
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingSearchRef = useRef<{ base: string; value: string } | null>(null);

  const allOptions = useMemo(
    () => extractMetricsGearFilterOptions(matches, snapshots, weapons),
    [matches, snapshots, weapons],
  );

  const optionMatches = scopedMatches ?? matches;

  const windowOptions = useMemo(
    () =>
      optionMatches === matches
        ? allOptions
        : extractMetricsGearFilterOptions(optionMatches, snapshots, weapons),
    [allOptions, matches, optionMatches, snapshots, weapons],
  );

  const filters = useMemo(
    () => parseMetricsGearFilters(searchParams, allOptions),
    [searchParams, allOptions],
  );

  const options = useMemo(
    () =>
      getScopedMetricsGearFilterOptions(
        optionMatches,
        snapshots,
        weapons,
        filters,
        windowOptions,
        allOptions,
      ),
    [allOptions, filters, optionMatches, snapshots, weapons, windowOptions],
  );

  const hasActiveFilter = hasActiveMetricsGearFilter(filters);

  const filteredMatches = useMemo(
    () => filterTelemetryMatchesByGear(matches, snapshots, weapons, filters),
    [matches, snapshots, weapons, filters],
  );

  const filteredMatchesWithoutRoll = useMemo(() => {
    if (!filters.weaponRoll) {
      return filteredMatches;
    }
    return filterTelemetryMatchesByGear(matches, snapshots, weapons, {
      ...filters,
      weaponRoll: '',
    });
  }, [filteredMatches, matches, snapshots, weapons, filters]);

  const applySearchMutation = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      const base = searchParams.toString();
      const current =
        pendingSearchRef.current && pendingSearchRef.current.base === base
          ? pendingSearchRef.current.value
          : base;
      const next = new URLSearchParams(current);
      mutate(next);
      pendingSearchRef.current = { base, value: next.toString() };
      setSearchParams(next, { replace: true, preventScrollReset: true });
    },
    [searchParams, setSearchParams],
  );

  const setExclusiveParam = useCallback(
    (setKey: string, clearKey: string, value: string) => {
      applySearchMutation((next) => {
        next.delete(clearKey);
        next.delete(METRICS_WEAPON_ROLL_PARAM);
        if (value) {
          next.set(setKey, value);
        } else {
          next.delete(setKey);
        }
      });
    },
    [applySearchMutation],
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
    applySearchMutation((next) => {
      next.delete(METRICS_KINETIC_PARAM);
      next.delete(METRICS_KINETIC_TYPE_PARAM);
      next.delete(METRICS_WEAPON_ROLL_PARAM);
    });
  }, [applySearchMutation]);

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
    applySearchMutation((next) => {
      next.delete(METRICS_ENERGY_PARAM);
      next.delete(METRICS_ENERGY_TYPE_PARAM);
      next.delete(METRICS_WEAPON_ROLL_PARAM);
    });
  }, [applySearchMutation]);

  const setPower = useCallback(
    (itemHash: string) =>
      setExclusiveParam(
        METRICS_POWER_PARAM,
        METRICS_POWER_TYPE_PARAM,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setPowerType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        METRICS_POWER_TYPE_PARAM,
        METRICS_POWER_PARAM,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearPower = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(METRICS_POWER_PARAM);
      next.delete(METRICS_POWER_TYPE_PARAM);
      next.delete(METRICS_WEAPON_ROLL_PARAM);
    });
  }, [applySearchMutation]);

  const setExoticArmor = useCallback(
    (itemHash: string) => {
      applySearchMutation((next) => {
        if (itemHash) {
          next.set(METRICS_EXOTIC_ARMOR_PARAM, itemHash);
        } else {
          next.delete(METRICS_EXOTIC_ARMOR_PARAM);
        }
      });
    },
    [applySearchMutation],
  );

  const setTraitPerk = useCallback(
    (perkHash: string) => {
      applySearchMutation((next) => {
        next.delete(METRICS_WEAPON_ROLL_PARAM);
        if (perkHash) {
          next.set(METRICS_TRAIT_PERK_PARAM, perkHash);
        } else {
          next.delete(METRICS_TRAIT_PERK_PARAM);
        }
      });
    },
    [applySearchMutation],
  );

  const setWeaponRoll = useCallback(
    (rollKey: string) => {
      applySearchMutation((next) => {
        next.delete(METRICS_TRAIT_PERK_PARAM);
        if (rollKey) {
          next.set(METRICS_WEAPON_ROLL_PARAM, rollKey);
        } else {
          next.delete(METRICS_WEAPON_ROLL_PARAM);
        }
      });
    },
    [applySearchMutation],
  );

  const clearWeaponRoll = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(METRICS_WEAPON_ROLL_PARAM);
    });
  }, [applySearchMutation]);

  const replaceGearFilters = useCallback(
    (nextFilters: Partial<MetricsGearFilterSelection>) => {
      applySearchMutation((next) => {
        next.delete(METRICS_KINETIC_PARAM);
        next.delete(METRICS_KINETIC_TYPE_PARAM);
        next.delete(METRICS_ENERGY_PARAM);
        next.delete(METRICS_ENERGY_TYPE_PARAM);
        next.delete(METRICS_POWER_PARAM);
        next.delete(METRICS_POWER_TYPE_PARAM);
        next.delete(METRICS_EXOTIC_ARMOR_PARAM);
        next.delete(METRICS_TRAIT_PERK_PARAM);
        next.delete(METRICS_WEAPON_ROLL_PARAM);

        if (nextFilters.kinetic) {
          next.set(METRICS_KINETIC_PARAM, nextFilters.kinetic);
        } else if (nextFilters.kineticType) {
          next.set(METRICS_KINETIC_TYPE_PARAM, nextFilters.kineticType);
        }
        if (nextFilters.energy) {
          next.set(METRICS_ENERGY_PARAM, nextFilters.energy);
        } else if (nextFilters.energyType) {
          next.set(METRICS_ENERGY_TYPE_PARAM, nextFilters.energyType);
        }
        if (nextFilters.power) {
          next.set(METRICS_POWER_PARAM, nextFilters.power);
        } else if (nextFilters.powerType) {
          next.set(METRICS_POWER_TYPE_PARAM, nextFilters.powerType);
        }
        if (nextFilters.exoticArmor) {
          next.set(METRICS_EXOTIC_ARMOR_PARAM, nextFilters.exoticArmor);
        }
        if (nextFilters.weaponRoll) {
          next.set(METRICS_WEAPON_ROLL_PARAM, nextFilters.weaponRoll);
        } else if (nextFilters.traitPerk) {
          next.set(METRICS_TRAIT_PERK_PARAM, nextFilters.traitPerk);
        }
      });
    },
    [applySearchMutation],
  );

  const clearGearFilters = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(METRICS_KINETIC_PARAM);
      next.delete(METRICS_KINETIC_TYPE_PARAM);
      next.delete(METRICS_ENERGY_PARAM);
      next.delete(METRICS_ENERGY_TYPE_PARAM);
      next.delete(METRICS_POWER_PARAM);
      next.delete(METRICS_POWER_TYPE_PARAM);
      next.delete(METRICS_EXOTIC_ARMOR_PARAM);
      next.delete(METRICS_TRAIT_PERK_PARAM);
      next.delete(METRICS_WEAPON_ROLL_PARAM);
    });
  }, [applySearchMutation]);

  return useMemo(
    () => ({
      options,
      filters,
      hasActiveFilter,
      filteredMatches,
      filteredMatchesWithoutRoll,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setPower,
      setPowerType,
      clearPower,
      setExoticArmor,
      setTraitPerk,
      setWeaponRoll,
      clearWeaponRoll,
      replaceGearFilters,
      clearGearFilters,
    }),
    [
      options,
      filters,
      hasActiveFilter,
      filteredMatches,
      filteredMatchesWithoutRoll,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setPower,
      setPowerType,
      clearPower,
      setExoticArmor,
      setTraitPerk,
      setWeaponRoll,
      clearWeaponRoll,
      replaceGearFilters,
      clearGearFilters,
    ],
  );
}
