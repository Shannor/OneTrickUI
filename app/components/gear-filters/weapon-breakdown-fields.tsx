import type { ReactNode } from 'react';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearCountUnit,
  type GearFacetItem,
  type GearFilterSelection,
  type WeaponFilterChanges,
} from '~/lib/gear-filters';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type { WeaponTypeBreakdown } from '~/lib/metrics-weapon-frames';

import { GearFacetPicker } from './gear-facet-picker';
import type { SlotWeaponTypeFrames } from './gear-filter-chips';

export function FilterField({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-w-0 space-y-1 ${className}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

export function SlotTypeFrameFields({
  slotTypeFrames,
  filters,
  countUnit,
  onChange,
}: {
  slotTypeFrames: SlotWeaponTypeFrames;
  filters: GearFilterSelection;
  countUnit: GearCountUnit;
  onChange: (changes: WeaponFilterChanges) => void;
}) {
  const slots = GEAR_WEAPON_SLOTS.filter(
    (slot) => (slotTypeFrames[slot]?.length ?? 0) > 0,
  );

  if (slots.length === 0) {
    return (
      <p className="py-4 text-xs text-muted-foreground">
        No weapon type and frame choices for the current filters.
      </p>
    );
  }

  return (
    <section aria-label="Weapon breakdown options" className="py-2">
      <p className="pb-2 text-xs text-muted-foreground">
        Choose a weapon type first, then narrow by frame within that slot.
      </p>
      {slots.map((slot) => {
        const label = GEAR_WEAPON_SLOT_LABELS[slot];
        const typeKey = `${slot}Type` as const;
        const frameKey = `${slot}Frame` as const;
        const types = slotTypeFrames[slot] ?? [];
        const selectedType = filters[typeKey];
        const selectedFrame = filters[frameKey] ?? '';
        const typeGroup = types.find(({ value }) => value === selectedType);
        const typeItems: GearFacetItem[] = types.map(
          ({ value, label: typeLabel, count }) => ({
            value,
            label: typeLabel,
            count,
          }),
        );
        if (selectedType && !typeGroup) {
          typeItems.push({ value: selectedType, label: selectedType, count: 0 });
        }
        const frameItems: GearFacetItem[] = [...(typeGroup?.frames ?? [])];
        if (
          selectedFrame &&
          !frameItems.some(({ value }) => value === selectedFrame)
        ) {
          frameItems.push({
            value: selectedFrame,
            label: `Frame ${selectedFrame}`,
            count: 0,
          });
        }

        return (
          <section
            key={slot}
            aria-label={`${label} type and frame filters`}
            className="min-w-0 space-y-2.5 border-b border-border/70 py-3 last:border-0"
          >
            <h3 className="text-sm font-semibold">{label}</h3>
            <div className="grid grid-cols-2 gap-3">
              <FilterField label="Weapon type">
                <GearFacetPicker
                  label={`${label} weapon type`}
                  allLabel="Choose a type"
                  searchPlaceholder={`Search ${slot} weapon types...`}
                  value={selectedType}
                  items={typeItems}
                  countUnit={countUnit}
                  asField
                  onValueChange={(nextType) => {
                    if (nextType !== selectedType) {
                      onChange({
                        [slot]: '',
                        [typeKey]: nextType,
                        [frameKey]: '',
                      });
                    }
                  }}
                />
              </FilterField>
              {selectedType && frameItems.length > 0 && (
                <FilterField label="Frame">
                  <GearFacetPicker
                    label={`${label} frame`}
                    allLabel="All frames"
                    searchPlaceholder={`Search ${slot} frames...`}
                    value={selectedFrame}
                    items={frameItems}
                    countUnit={countUnit}
                    asField
                    onValueChange={(nextFrame) =>
                      onChange({ [slot]: '', [frameKey]: nextFrame })
                    }
                  />
                </FilterField>
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}

export function WeaponBreakdownFields({
  types,
  selection,
  countUnit,
  onChange,
}: {
  types: WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
  countUnit: GearCountUnit;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}) {
  const type = types.find(({ name }) => name === selection.weaponType);
  const typeItems: GearFacetItem[] = types.map(({ name, games }) => ({
    value: name,
    label: name,
    count: games,
  }));
  if (selection.weaponType && !type) {
    typeItems.push({
      value: selection.weaponType,
      label: selection.weaponType,
      count: 0,
    });
  }
  const frameItems: GearFacetItem[] = (type?.frames ?? []).map(
    ({ name, icon, games }) => ({
      value: name,
      label: name,
      icon,
      count: games,
      darkIconBackdrop: true,
    }),
  );
  if (
    selection.frame &&
    !frameItems.some(({ value }) => value === selection.frame)
  ) {
    frameItems.push({
      value: selection.frame,
      label: selection.frame,
      count: 0,
    });
  }

  return (
    <section aria-label="Weapon breakdown options" className="space-y-3 py-4">
      <p className="text-xs text-muted-foreground">
        Compare weapons and frames for the selected date range and game mode.
      </p>
      <div className="grid grid-cols-2 gap-3">
        {typeItems.length > 0 && (
          <FilterField label="Weapon type">
            <GearFacetPicker
              label="Weapon type"
              allLabel="Choose a type"
              searchPlaceholder="Search weapon types..."
              value={selection.weaponType}
              items={typeItems}
              countUnit={countUnit}
              asField
              onValueChange={(weaponType) => {
                if (weaponType !== selection.weaponType) {
                  onChange({ weaponType, frame: '' });
                }
              }}
            />
          </FilterField>
        )}
        {frameItems.length > 0 && (
          <FilterField label="Frame">
            <GearFacetPicker
              label="Breakdown frame"
              allLabel="All frames"
              searchPlaceholder="Search frames..."
              value={selection.frame}
              items={frameItems}
              countUnit={countUnit}
              asField
              onValueChange={(frame) => onChange({ ...selection, frame })}
            />
          </FilterField>
        )}
      </div>
    </section>
  );
}
