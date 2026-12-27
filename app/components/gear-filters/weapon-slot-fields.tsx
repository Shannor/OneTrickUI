import {
  GEAR_WEAPON_SLOT_LABELS,
  type GearCountUnit,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  type WeaponFilterChanges,
} from '~/lib/gear-filters';

import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';
import { FilterField } from './weapon-breakdown-fields';

export interface WeaponSlotFieldsProps {
  slot: GearWeaponSlot;
  filters: GearFilterSelection;
  options: GearSlotOptions;
  countUnit: GearCountUnit;
  onChange: (changes: WeaponFilterChanges) => void;
}

export function WeaponSlotFields({
  slot,
  filters,
  options,
  countUnit,
  onChange,
}: WeaponSlotFieldsProps) {
  const label = GEAR_WEAPON_SLOT_LABELS[slot];
  const typeKey = `${slot}Type` as const;
  const frameKey = `${slot}Frame` as const;

  return (
    <section
      aria-label={`${label} weapon filters`}
      className="min-w-0 space-y-2.5 border-b border-border/70 py-3 last:border-0"
    >
      <h3 className="text-sm font-semibold">{label}</h3>
      <FilterField label="Weapon or type">
        <SlotWeaponFilterPicker
          slotLabel={label}
          allLabel="Any weapon"
          searchPlaceholder={`Search ${slot} weapons or types...`}
          weaponValue={filters[slot]}
          weaponTypeValue={filters[typeKey]}
          slotOptions={options}
          countUnit={countUnit}
          asField
          onWeaponChange={(hash) =>
            onChange({ [slot]: hash, [typeKey]: '', [frameKey]: '' })
          }
          onWeaponTypeChange={(type) =>
            onChange({
              [slot]: '',
              [typeKey]: type,
              ...(type !== filters[typeKey] ? { [frameKey]: '' } : {}),
            })
          }
          onClearSlot={() =>
            onChange({ [slot]: '', [typeKey]: '', [frameKey]: '' })
          }
        />
      </FilterField>
    </section>
  );
}
