import { X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import {
  type GearCountUnit,
  type GearFilterOptions,
  type GearFilterSelection,
  formatGearCount,
  hasActiveGearFilter,
} from '~/lib/gear-filters';
import { cn } from '~/lib/utils';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

function describeArchetypeScope(filters: GearFilterSelection): string {
  const weaponTypes = [
    ['Kinetic', filters.kineticType],
    ['Energy', filters.energyType],
    ['Power', filters.powerType],
  ]
    .filter(([, type]) => type)
    .map(([slot, type]) => `${slot} ${type}`);

  return weaponTypes.length > 0
    ? `Frame on ${weaponTypes.join(' or ')}`
    : 'Frame on any equipped weapon';
}

export interface GearFilterBarProps {
  options: GearFilterOptions;
  filters: GearFilterSelection;
  onKineticChange: (itemHash: string) => void;
  onKineticTypeChange: (typeName: string) => void;
  onClearKinetic: () => void;
  onEnergyChange: (itemHash: string) => void;
  onEnergyTypeChange: (typeName: string) => void;
  onClearEnergy: () => void;
  onPowerChange: (itemHash: string) => void;
  onPowerTypeChange: (typeName: string) => void;
  onClearPower: () => void;
  onIntrinsicFrameChange?: (hash: string) => void;
  onExoticArmorChange: (itemHash: string) => void;
  onTraitPerkChange: (perkName: string) => void;
  onClearWeaponRoll?: () => void;
  onClearFilters: () => void;
  countUnit?: GearCountUnit;
  matchedCount?: number;
  totalCount?: number;
  className?: string;
}

export function GearFilterBar({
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
  onIntrinsicFrameChange,
  onExoticArmorChange,
  onTraitPerkChange,
  onClearWeaponRoll,
  onClearFilters,
  countUnit = 'match',
  matchedCount,
  totalCount,
  className,
}: GearFilterBarProps) {
  const selectedRollOption = filters.weaponRoll
    ? options.weaponRolls?.find((item) => item.rollKey === filters.weaponRoll)
    : undefined;

  const hasKinetic =
    options.kinetic.weapons.length > 0 ||
    options.kinetic.weaponTypes.length > 0;
  const hasEnergy =
    options.energy.weapons.length > 0 || options.energy.weaponTypes.length > 0;
  const hasPower =
    options.power.weapons.length > 0 || options.power.weaponTypes.length > 0;
  const hasActiveFilter = hasActiveGearFilter(filters);
  const frames = options.intrinsicFrames ?? [];

  if (
    !hasActiveFilter &&
    !hasKinetic &&
    !hasEnergy &&
    !hasPower &&
    frames.length === 0 &&
    options.exoticArmor.length === 0 &&
    options.traitPerks.length === 0
  ) {
    return null;
  }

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
        countUnit={countUnit}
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
        countUnit={countUnit}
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
        countUnit={countUnit}
        onWeaponChange={onPowerChange}
        onWeaponTypeChange={onPowerTypeChange}
        onClearSlot={onClearPower}
      />

      {onIntrinsicFrameChange && (
        <GearFacetPicker
          label="Weapon Archetype"
          allLabel="All Archetypes"
          searchPlaceholder="Search intrinsic frames..."
          scopeDescription={describeArchetypeScope(filters)}
          value={filters.intrinsicFrame}
          items={frames}
          countUnit={countUnit}
          onValueChange={onIntrinsicFrameChange}
        />
      )}

      <GearFacetPicker
        label="Exotic Armor"
        allLabel="All Exotics"
        searchPlaceholder="Search exotic armor..."
        value={filters.exoticArmor}
        items={options.exoticArmor}
        countUnit={countUnit}
        onValueChange={onExoticArmorChange}
      />

      <GearFacetPicker
        label="Trait Perk"
        allLabel="All Perks"
        searchPlaceholder="Search weapon trait perks..."
        value={filters.traitPerk}
        items={options.traitPerks}
        countUnit={countUnit}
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
          <X
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      )}

      {hasActiveFilter && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {matchedCount !== undefined && totalCount !== undefined && (
            <span className="font-sans text-xs tabular-nums text-muted-foreground">
              {matchedCount} of {formatGearCount(totalCount, countUnit)}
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
