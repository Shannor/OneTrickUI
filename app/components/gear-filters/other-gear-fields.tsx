import type {
  GearCountUnit,
  GearFilterOptions,
  GearFilterSelection,
} from '~/lib/gear-filters';

import { GearFacetPicker } from './gear-facet-picker';
import { rollLabel } from './gear-filter-chips';
import { FilterField } from './weapon-breakdown-fields';

export interface OtherGearFieldsProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  countUnit: GearCountUnit;
  onChange: (changes: Partial<GearFilterSelection>) => void;
}

export function OtherGearFields({
  filters,
  options,
  countUnit,
  onChange,
}: OtherGearFieldsProps) {
  const rolls =
    options.weaponRolls?.map((roll) => ({
      value: roll.rollKey,
      label: rollLabel(roll),
      subtitle: roll.weaponName,
      count: roll.matchCount ?? 0,
    })) ?? [];

  if (
    !options.exoticArmor.length &&
    !options.traitPerks.length &&
    !rolls.length
  ) {
    return (
      <p className="text-xs text-muted-foreground">
        No other gear choices for the current filters.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      {options.exoticArmor.length > 0 && (
        <FilterField label="Exotic armor">
          <GearFacetPicker
            label="Exotic Armor"
            allLabel="Any exotic"
            searchPlaceholder="Search exotic armor..."
            value={filters.exoticArmor}
            items={options.exoticArmor}
            countUnit={countUnit}
            asField
            onValueChange={(exoticArmor) => onChange({ exoticArmor })}
          />
        </FilterField>
      )}
      {options.traitPerks.length > 0 && (
        <FilterField label="Trait perk">
          <GearFacetPicker
            label="Trait Perk"
            allLabel="Any perk"
            searchPlaceholder="Search weapon trait perks..."
            value={filters.traitPerk}
            items={options.traitPerks}
            countUnit={countUnit}
            asField
            onValueChange={(traitPerk) =>
              onChange({ traitPerk, weaponRoll: '' })
            }
          />
        </FilterField>
      )}
      {rolls.length > 0 && (
        <FilterField label="Weapon roll" className="col-span-2">
          <GearFacetPicker
            label="Weapon Roll"
            allLabel="Any roll"
            searchPlaceholder="Search weapons or roll perks..."
            value={filters.weaponRoll}
            items={rolls}
            countUnit={countUnit}
            asField
            onValueChange={(weaponRoll) =>
              onChange({ weaponRoll, traitPerk: '' })
            }
          />
        </FilterField>
      )}
    </div>
  );
}
