import { X } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '~/components/ui/button';
import {
  type MetricsGearFilterOptions,
  type MetricsGearFilterSelection,
  hasActiveMetricsGearFilter,
} from '~/lib/metrics-gear-filters';
import { cn } from '~/lib/utils';

import { GearFacetPicker } from './gear-facet-picker';
import type { GearFacetItem } from './gear-facet-rows';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

export interface MetricsGearFilterBarProps {
  options: MetricsGearFilterOptions;
  filters: MetricsGearFilterSelection;
  onKineticChange: (itemHash: string) => void;
  onKineticTypeChange: (typeName: string) => void;
  onClearKinetic: () => void;
  onEnergyChange: (itemHash: string) => void;
  onEnergyTypeChange: (typeName: string) => void;
  onClearEnergy: () => void;
  onPowerChange: (itemHash: string) => void;
  onPowerTypeChange: (typeName: string) => void;
  onClearPower: () => void;
  onExoticArmorChange: (itemHash: string) => void;
  onTraitPerkChange: (perkHash: string) => void;
  onClearWeaponRoll?: () => void;
  onClearFilters: () => void;
  matchedCount?: number;
  totalCount?: number;
  className?: string;
}

export function MetricsGearFilterBar({
  options,
  filters,
  onKineticChange,
  onKineticTypeChange,
  onClearKinetic,
  onEnergyChange,
  onEnergyTypeChange,
  onClearEnergy,
  onPowerChange,
  onPowerTypeChange,
  onClearPower,
  onExoticArmorChange,
  onTraitPerkChange,
  onClearWeaponRoll,
  onClearFilters,
  matchedCount,
  totalCount,
  className,
}: MetricsGearFilterBarProps) {
  const exoticArmorItems = useMemo<GearFacetItem[]>(
    () =>
      options.exoticArmor.map((item) => ({
        value: item.itemHash,
        label: item.name,
        subtitle: item.itemTypeDisplayName,
        icon: item.icon,
        tierType: item.tierType,
        matchCount: item.matchCount,
      })),
    [options.exoticArmor],
  );

  const traitPerkItems = useMemo<GearFacetItem[]>(
    () =>
      options.traitPerks.map((item) => ({
        value: item.name,
        label: item.name,
        subtitle:
          item.weaponCount > 1 ? `${item.weaponCount} weapons` : undefined,
        icon: item.icon,
        darkIconBackdrop: true,
        matchCount: item.matchCount,
      })),
    [options.traitPerks],
  );

  const selectedRollOption = useMemo(
    () =>
      filters.weaponRoll
        ? options.weaponRolls.find(
            (item) => item.rollKey === filters.weaponRoll,
          )
        : undefined,
    [filters.weaponRoll, options.weaponRolls],
  );

  const hasKinetic =
    options.kinetic.weapons.length > 0 ||
    options.kinetic.weaponTypes.length > 0;
  const hasEnergy =
    options.energy.weapons.length > 0 || options.energy.weaponTypes.length > 0;
  const hasPower =
    options.power.weapons.length > 0 || options.power.weaponTypes.length > 0;

  if (
    !hasKinetic &&
    !hasEnergy &&
    !hasPower &&
    exoticArmorItems.length === 0 &&
    traitPerkItems.length === 0
  ) {
    return null;
  }

  const hasActiveFilter = hasActiveMetricsGearFilter(filters);

  return (
    <div
      role="group"
      aria-label="Gear filters"
      className={cn(
        'flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center',
        className,
      )}
    >
      <SlotWeaponFilterPicker
        slotLabel="Kinetic"
        allLabel="All Kinetic"
        searchPlaceholder="Search kinetic weapons or types..."
        weaponValue={filters.kinetic}
        weaponTypeValue={filters.kineticType}
        slotOptions={options.kinetic}
        onWeaponChange={onKineticChange}
        onWeaponTypeChange={onKineticTypeChange}
        onClearSlot={onClearKinetic}
      />

      <SlotWeaponFilterPicker
        slotLabel="Energy"
        allLabel="All Energy"
        searchPlaceholder="Search energy weapons or types..."
        weaponValue={filters.energy}
        weaponTypeValue={filters.energyType}
        slotOptions={options.energy}
        onWeaponChange={onEnergyChange}
        onWeaponTypeChange={onEnergyTypeChange}
        onClearSlot={onClearEnergy}
      />

      <SlotWeaponFilterPicker
        slotLabel="Power"
        allLabel="All Power"
        searchPlaceholder="Search power weapons or types..."
        weaponValue={filters.power}
        weaponTypeValue={filters.powerType}
        slotOptions={options.power}
        onWeaponChange={onPowerChange}
        onWeaponTypeChange={onPowerTypeChange}
        onClearSlot={onClearPower}
      />

      <GearFacetPicker
        label="Exotic Armor"
        allLabel="All Exotics"
        searchPlaceholder="Search exotic armor..."
        value={filters.exoticArmor}
        items={exoticArmorItems}
        onValueChange={onExoticArmorChange}
      />

      <GearFacetPicker
        label="Trait Perk"
        allLabel="All Perks"
        searchPlaceholder="Search weapon trait perks..."
        value={filters.traitPerk}
        items={traitPerkItems}
        onValueChange={onTraitPerkChange}
      />

      {selectedRollOption && onClearWeaponRoll && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClearWeaponRoll}
          aria-label="Clear selected roll"
          className="min-h-11 max-w-full justify-between gap-1.5 border-primary/50 bg-primary/10 px-2.5 font-sans text-xs text-foreground hover:bg-primary/15 sm:min-h-8"
        >
          <span className="truncate">
            <span className="text-muted-foreground">Roll:</span>{' '}
            {selectedRollOption.traitPerks.map((perk) => perk.name).join(' + ')}
          </span>
          <X className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      )}

      {hasActiveFilter && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {matchedCount !== undefined && totalCount !== undefined && (
            <span className="font-sans text-xs tabular-nums text-muted-foreground">
              {matchedCount} of {totalCount}{' '}
              {totalCount === 1 ? 'match' : 'matches'}
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="min-h-11 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-8"
          >
            <X className="size-3.5" aria-hidden="true" />
            Clear gear
          </Button>
        </div>
      )}
    </div>
  );
}
