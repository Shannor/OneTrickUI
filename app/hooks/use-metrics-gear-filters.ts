import { useCallback, useMemo } from 'react';
import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import {
  type SearchParamMutator,
  useSearchParamUpdater,
} from '~/hooks/use-search-param-updater';
import {
  GEAR_FILTER_PARAMS,
  type GearFacetItem,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  WEAPON_FILTER_KEYS,
  type WeaponFilterChanges,
  applyWeaponFilterChanges,
  hasActiveGearFilter,
  parseGearFilters,
  validateGearFilters,
  writeGearFilters,
} from '~/lib/gear-filters';
import {
  type MetricsGearExoticArmorOption,
  type MetricsGearFilterOptions,
  type MetricsGearSlotOptions,
  type MetricsGearWeaponOption,
  extractMetricsGearFilterOptions,
  filterTelemetryMatchesByGear,
  getScopedMetricsGearFilterOptions,
} from '~/lib/metrics-gear-filters';

export interface UseMetricsGearFiltersOptions {
  matches: readonly TelemetryMatch[];
  scopedMatches?: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  searchParams?: URLSearchParams;
  updateSearchParams?: SearchParamMutator;
}

export interface MetricsGearFiltersState {
  options: GearFilterOptions;
  filters: GearFilterSelection;
  hasActiveFilter: boolean;
  filteredMatches: TelemetryMatch[];
  filteredMatchesWithoutRoll: TelemetryMatch[];
  hasFrameTelemetry: boolean;
  previewWeaponFilters: (changes: WeaponFilterChanges) => WeaponFilterPreview;
  applyWeaponFilters: (changes: WeaponFilterChanges) => void;
  setKinetic: (itemHash: string) => void;
  setKineticType: (typeName: string) => void;
  clearKinetic: () => void;
  setEnergy: (itemHash: string) => void;
  setEnergyType: (typeName: string) => void;
  clearEnergy: () => void;
  setPower: (itemHash: string) => void;
  setPowerType: (typeName: string) => void;
  clearPower: () => void;
  setIntrinsicFrame: (hash: string) => void;
  setSlotFrame: (slot: GearWeaponSlot, hash: string) => void;
  setExoticArmor: (itemHash: string) => void;
  setTraitPerk: (perkName: string) => void;
  setWeaponRoll: (rollKey: string) => void;
  clearWeaponRoll: () => void;
  replaceGearFilters: (next: Partial<GearFilterSelection>) => void;
  clearGearFilters: () => void;
}

export interface WeaponFilterPreview {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  matchCount: number;
}

function toGearItem(
  item: MetricsGearWeaponOption | MetricsGearExoticArmorOption,
): GearFacetItem {
  return {
    value: item.itemHash,
    label: item.name,
    subtitle: item.itemTypeDisplayName,
    icon: item.icon,
    tierType: item.tierType,
    count: item.matchCount,
  };
}

function toSlotOptions(slot: MetricsGearSlotOptions): GearSlotOptions {
  return {
    weapons: slot.weapons.map(toGearItem),
    frames: slot.frames.map(toFrameItem),
    weaponTypes: slot.weaponTypes.map(({ name, matchCount }) => ({
      value: name,
      label: name,
      count: matchCount,
    })),
  };
}

function toFrameItem({
  hash,
  name,
  icon,
  matchCount,
  weaponNames,
}: MetricsGearSlotOptions['frames'][number]): GearFacetItem {
  const [example] = weaponNames;
  const additional = weaponNames.size - 1;
  return {
    value: hash,
    label: name,
    subtitle: additional > 0 ? `${example} + ${additional} more` : example,
    icon,
    darkIconBackdrop: true,
    count: matchCount,
  };
}

function toGearFilterOptions(
  options: MetricsGearFilterOptions,
): GearFilterOptions {
  return {
    kinetic: toSlotOptions(options.kinetic),
    energy: toSlotOptions(options.energy),
    power: toSlotOptions(options.power),
    intrinsicFrames: options.intrinsicFrames.map(toFrameItem),
    exoticArmor: options.exoticArmor.map(toGearItem),
    traitPerks: options.traitPerks.map(
      ({ name, icon, weaponCount, matchCount }) => ({
        value: name,
        label: name,
        icon,
        subtitle: weaponCount > 1 ? `${weaponCount} weapons` : undefined,
        darkIconBackdrop: true,
        count: matchCount,
      }),
    ),
    weaponRolls: options.weaponRolls,
  };
}

export function useMetricsGearFilters({
  matches,
  scopedMatches,
  snapshots,
  weapons,
  searchParams: externalSearchParams,
  updateSearchParams: externalUpdateSearchParams,
}: UseMetricsGearFiltersOptions): MetricsGearFiltersState {
  const localUpdater = useSearchParamUpdater();
  const searchParams = externalSearchParams ?? localUpdater.searchParams;
  const applySearchMutation =
    externalUpdateSearchParams ?? localUpdater.updateSearchParams;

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
    () => validateGearFilters(parseGearFilters(searchParams), allOptions),
    [searchParams, allOptions],
  );

  const optionsForFilters = useCallback(
    (selection: GearFilterSelection) =>
      toGearFilterOptions(
        getScopedMetricsGearFilterOptions(
          optionMatches,
          snapshots,
          weapons,
          selection,
          windowOptions,
          allOptions,
        ),
      ),
    [allOptions, optionMatches, snapshots, weapons, windowOptions],
  );
  const options = useMemo(
    () => optionsForFilters(filters),
    [optionsForFilters, filters],
  );
  const hasFrameTelemetry = allOptions.intrinsicFrames.length > 0;

  const previewWeaponFilters = useCallback(
    (changes: WeaponFilterChanges): WeaponFilterPreview => {
      const selection = applyWeaponFilterChanges(filters, changes);
      return {
        filters: selection,
        options: optionsForFilters(selection),
        matchCount: filterTelemetryMatchesByGear(
          optionMatches,
          snapshots,
          weapons,
          selection,
        ).length,
      };
    },
    [filters, optionMatches, optionsForFilters, snapshots, weapons],
  );

  const applyWeaponFilters = useCallback(
    (changes: WeaponFilterChanges) => {
      applySearchMutation((next) => {
        const selection = applyWeaponFilterChanges(
          validateGearFilters(parseGearFilters(next), allOptions),
          changes,
        );
        for (const key of WEAPON_FILTER_KEYS) {
          const value = selection[key];
          if (value) {
            next.set(GEAR_FILTER_PARAMS[key], value);
          } else {
            next.delete(GEAR_FILTER_PARAMS[key]);
          }
        }
        if (!selection.weaponRoll) {
          next.delete(GEAR_FILTER_PARAMS.weaponRoll);
        }
      });
    },
    [allOptions, applySearchMutation],
  );

  const hasActiveFilter = hasActiveGearFilter(filters);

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

  const setExclusiveParam = useCallback(
    (setKey: string, clearKey: string, value: string) => {
      applySearchMutation((next) => {
        next.delete(clearKey);
        next.delete(GEAR_FILTER_PARAMS.weaponRoll);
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
        GEAR_FILTER_PARAMS.kinetic,
        GEAR_FILTER_PARAMS.kineticType,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setKineticType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        GEAR_FILTER_PARAMS.kineticType,
        GEAR_FILTER_PARAMS.kinetic,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearKinetic = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(GEAR_FILTER_PARAMS.kinetic);
      next.delete(GEAR_FILTER_PARAMS.kineticType);
      next.delete(GEAR_FILTER_PARAMS.weaponRoll);
    });
  }, [applySearchMutation]);

  const setEnergy = useCallback(
    (itemHash: string) =>
      setExclusiveParam(
        GEAR_FILTER_PARAMS.energy,
        GEAR_FILTER_PARAMS.energyType,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setEnergyType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        GEAR_FILTER_PARAMS.energyType,
        GEAR_FILTER_PARAMS.energy,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearEnergy = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(GEAR_FILTER_PARAMS.energy);
      next.delete(GEAR_FILTER_PARAMS.energyType);
      next.delete(GEAR_FILTER_PARAMS.weaponRoll);
    });
  }, [applySearchMutation]);

  const setPower = useCallback(
    (itemHash: string) =>
      setExclusiveParam(
        GEAR_FILTER_PARAMS.power,
        GEAR_FILTER_PARAMS.powerType,
        itemHash,
      ),
    [setExclusiveParam],
  );

  const setPowerType = useCallback(
    (typeName: string) =>
      setExclusiveParam(
        GEAR_FILTER_PARAMS.powerType,
        GEAR_FILTER_PARAMS.power,
        typeName,
      ),
    [setExclusiveParam],
  );

  const clearPower = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(GEAR_FILTER_PARAMS.power);
      next.delete(GEAR_FILTER_PARAMS.powerType);
      next.delete(GEAR_FILTER_PARAMS.weaponRoll);
    });
  }, [applySearchMutation]);

  const setIntrinsicFrame = useCallback(
    (hash: string) => {
      applySearchMutation((next) => {
        if (hash) {
          next.set(GEAR_FILTER_PARAMS.intrinsicFrame, hash);
        } else {
          next.delete(GEAR_FILTER_PARAMS.intrinsicFrame);
        }
      });
    },
    [applySearchMutation],
  );

  const setSlotFrame = useCallback(
    (slot: GearWeaponSlot, hash: string) => {
      applySearchMutation((next) => {
        const key = GEAR_FILTER_PARAMS[`${slot}Frame`];
        next.delete(GEAR_FILTER_PARAMS.intrinsicFrame);
        if (hash) {
          next.set(key, hash);
        } else {
          next.delete(key);
        }
      });
    },
    [applySearchMutation],
  );

  const setExoticArmor = useCallback(
    (itemHash: string) => {
      applySearchMutation((next) => {
        if (itemHash) {
          next.set(GEAR_FILTER_PARAMS.exoticArmor, itemHash);
        } else {
          next.delete(GEAR_FILTER_PARAMS.exoticArmor);
        }
      });
    },
    [applySearchMutation],
  );

  const setTraitPerk = useCallback(
    (perkName: string) => {
      applySearchMutation((next) => {
        next.delete(GEAR_FILTER_PARAMS.weaponRoll);
        if (perkName) {
          next.set(GEAR_FILTER_PARAMS.traitPerk, perkName);
        } else {
          next.delete(GEAR_FILTER_PARAMS.traitPerk);
        }
      });
    },
    [applySearchMutation],
  );

  const setWeaponRoll = useCallback(
    (rollKey: string) => {
      applySearchMutation((next) => {
        next.delete(GEAR_FILTER_PARAMS.traitPerk);
        if (rollKey) {
          next.set(GEAR_FILTER_PARAMS.weaponRoll, rollKey);
        } else {
          next.delete(GEAR_FILTER_PARAMS.weaponRoll);
        }
      });
    },
    [applySearchMutation],
  );

  const clearWeaponRoll = useCallback(() => {
    applySearchMutation((next) => {
      next.delete(GEAR_FILTER_PARAMS.weaponRoll);
    });
  }, [applySearchMutation]);

  const replaceGearFilters = useCallback(
    (nextFilters: Partial<GearFilterSelection>) => {
      applySearchMutation((next) => writeGearFilters(next, nextFilters));
    },
    [applySearchMutation],
  );

  const clearGearFilters = useCallback(() => {
    replaceGearFilters({});
  }, [replaceGearFilters]);

  return useMemo(
    () => ({
      options,
      filters,
      hasActiveFilter,
      filteredMatches,
      filteredMatchesWithoutRoll,
      hasFrameTelemetry,
      previewWeaponFilters,
      applyWeaponFilters,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setPower,
      setPowerType,
      clearPower,
      setIntrinsicFrame,
      setSlotFrame,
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
      hasFrameTelemetry,
      previewWeaponFilters,
      applyWeaponFilters,
      setKinetic,
      setKineticType,
      clearKinetic,
      setEnergy,
      setEnergyType,
      clearEnergy,
      setPower,
      setPowerType,
      clearPower,
      setIntrinsicFrame,
      setSlotFrame,
      setExoticArmor,
      setTraitPerk,
      setWeaponRoll,
      clearWeaponRoll,
      replaceGearFilters,
      clearGearFilters,
    ],
  );
}
