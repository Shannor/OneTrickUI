import { X } from 'lucide-react';
import { useId } from 'react';
import { Button } from '~/components/ui/button';
import type {
  GearCountUnit,
  GearFilterOptions,
  GearFilterSelection,
  GearWeaponSlot,
  WeaponFilterChanges,
} from '~/lib/gear-filters';

import { OtherGearFields } from './other-gear-fields';
import { WeaponSlotFields } from './weapon-slot-fields';

export interface GearFilterFieldsProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  availableSlots: readonly GearWeaponSlot[];
  countUnit: GearCountUnit;
  legacyLabel?: string;
  onWeaponsChange: (changes: WeaponFilterChanges) => void;
  onOtherGearChange: (changes: Partial<GearFilterSelection>) => void;
}

export function GearFilterFields({
  filters,
  options,
  availableSlots,
  countUnit,
  legacyLabel,
  onWeaponsChange,
  onOtherGearChange,
}: GearFilterFieldsProps) {
  const weaponsHeadingId = useId();
  const otherGearHeadingId = useId();

  return (
    <>
      <section aria-labelledby={weaponsHeadingId} className="pt-4">
        <h2 id={weaponsHeadingId} className="text-sm font-semibold">
          Weapons
        </h2>
        {legacyLabel && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 gap-2"
            onClick={() => onWeaponsChange({ intrinsicFrame: '' })}
          >
            Frame · {legacyLabel}
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        )}
        {availableSlots.length ? (
          availableSlots.map((slot) => (
            <WeaponSlotFields
              key={slot}
              slot={slot}
              filters={filters}
              options={options[slot]}
              countUnit={countUnit}
              onChange={onWeaponsChange}
            />
          ))
        ) : (
          <p className="py-3 text-xs text-muted-foreground">
            No weapon choices for the current filters.
          </p>
        )}
      </section>
      <section aria-labelledby={otherGearHeadingId} className="space-y-3 py-4">
        <h2 id={otherGearHeadingId} className="text-sm font-semibold">
          Other gear
        </h2>
        <OtherGearFields
          filters={filters}
          options={options}
          countUnit={countUnit}
          onChange={onOtherGearChange}
        />
      </section>
    </>
  );
}
