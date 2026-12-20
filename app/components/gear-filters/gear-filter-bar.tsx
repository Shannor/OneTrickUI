import { X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import {
  GEAR_WEAPON_SLOTS,
  type GearCountUnit,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearWeaponSlot,
  formatGearCount,
  hasActiveGearFilter,
} from '~/lib/gear-filters';
import { cn } from '~/lib/utils';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';
import { WeaponSlotFrames } from './weapon-slot-frames';

const SLOT_LABELS = { kinetic: 'Kinetic', energy: 'Energy', power: 'Power' };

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
  onSlotFrameChange?: (slot: GearWeaponSlot, hash: string) => void;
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
  onSlotFrameChange,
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

  const activeSlots = GEAR_WEAPON_SLOTS.filter((slot) => {
    const { weapons, weaponTypes, frames } = options[slot];
    return (
      weapons.length > 0 || weaponTypes.length > 0 || Boolean(frames?.length)
    );
  });
  const weaponHandlers = {
    kinetic: {
      onWeaponChange: onKineticChange,
      onWeaponTypeChange: onKineticTypeChange,
      onClearSlot: onClearKinetic,
    },
    energy: {
      onWeaponChange: onEnergyChange,
      onWeaponTypeChange: onEnergyTypeChange,
      onClearSlot: onClearEnergy,
    },
    power: {
      onWeaponChange: onPowerChange,
      onWeaponTypeChange: onPowerTypeChange,
      onClearSlot: onClearPower,
    },
  };
  const hasActiveFilter = hasActiveGearFilter(filters);
  const legacyFrame = filters.intrinsicFrame
    ? options.intrinsicFrames?.find(
        (item) => item.value === filters.intrinsicFrame,
      )
    : undefined;
  const showFramePanel =
    Boolean(onSlotFrameChange) &&
    activeSlots.some((slot) => options[slot].frames?.length);

  if (
    !hasActiveFilter &&
    activeSlots.length === 0 &&
    options.exoticArmor.length === 0 &&
    options.traitPerks.length === 0
  ) {
    return null;
  }

  const weaponPickers = activeSlots.map((slot) => {
    const slotLabel = SLOT_LABELS[slot];
    const picker = (
      <SlotWeaponFilterPicker
        key={slot}
        slotLabel={slotLabel}
        allLabel={`All ${slotLabel}`}
        searchPlaceholder={`Search ${slot} weapons or types...`}
        weaponValue={filters[slot]}
        weaponTypeValue={filters[`${slot}Type`]}
        slotOptions={options[slot]}
        countUnit={countUnit}
        {...weaponHandlers[slot]}
      />
    );
    return showFramePanel && onSlotFrameChange ? (
      <div
        key={slot}
        className="flex min-w-0 flex-col items-start gap-2 border-t border-border/60 py-3"
      >
        {picker}
        <WeaponSlotFrames
          slotLabel={slotLabel}
          frames={options[slot].frames ?? []}
          value={filters[`${slot}Frame`] ?? ''}
          countUnit={countUnit}
          onChange={(hash) => onSlotFrameChange(slot, hash)}
        />
      </div>
    ) : (
      picker
    );
  });

  return (
    <div
      role="group"
      aria-label="Gear filters"
      className={cn(
        'flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center',
        className,
      )}
    >
      {showFramePanel ? (
        <section
          aria-label="Weapons"
          className="w-full min-w-0 rounded-lg border border-border/70 px-3 pt-3"
        >
          <h2 className="mb-2 text-sm font-semibold">Weapons</h2>
          <div className="grid gap-x-4 lg:grid-cols-3">{weaponPickers}</div>
        </section>
      ) : (
        weaponPickers
      )}

      {legacyFrame && onIntrinsicFrameChange && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Clear frame filter ${legacyFrame.label}`}
          onClick={() => onIntrinsicFrameChange('')}
        >
          Frame · {legacyFrame.label}
          <X className="size-3.5" aria-hidden="true" />
        </Button>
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
