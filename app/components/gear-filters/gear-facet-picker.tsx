import { useMemo, useState } from 'react';
import type { GearCountUnit, GearFacetItem } from '~/lib/gear-filters';
import { setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import {
  GEAR_FACET_SEARCH_THRESHOLD,
  GearFacetPopover,
} from './gear-facet-popover';
import { AllItemsOptionRow, GearFacetItemRow } from './gear-facet-rows';

export interface GearFacetPickerProps {
  label: string;
  allLabel: string;
  searchPlaceholder: string;
  scopeDescription?: string;
  value: string;
  items: readonly GearFacetItem[];
  countUnit: GearCountUnit;
  onValueChange: (value: string) => void;
}

export function GearFacetPicker({
  label,
  allLabel,
  searchPlaceholder,
  scopeDescription,
  value,
  items,
  countUnit,
  onValueChange,
}: GearFacetPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedItem = useMemo(
    () => items.find((item) => item.value === value),
    [items, value],
  );

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return items;
    }
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(normalized) ||
        item.subtitle?.toLowerCase().includes(normalized),
    );
  }, [items, query]);

  if (items.length === 0) {
    return null;
  }

  function handleSelect(nextValue: string) {
    onValueChange(nextValue);
    setOpen(false);
    setQuery('');
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  }

  return (
    <GearFacetPopover
      open={open}
      onOpenChange={handleOpenChange}
      triggerAriaLabel={`Filter by ${label}`}
      listboxLabel={label}
      trigger={{
        prefix: `${label}:`,
        text: selectedItem ? selectedItem.label : allLabel,
        description: scopeDescription,
        icon: setBungieUrl(selectedItem?.icon),
        darkIconBackdrop: selectedItem?.darkIconBackdrop,
        rarityClass: selectedItem
          ? getWeaponRarityClass({ tierType: selectedItem.tierType })
          : undefined,
        isActive: Boolean(selectedItem),
      }}
      showSearch={items.length >= GEAR_FACET_SEARCH_THRESHOLD}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder={searchPlaceholder}
    >
      <AllItemsOptionRow
        label={allLabel}
        selected={!value}
        onSelect={() => handleSelect('')}
      />

      {filteredItems.length > 0 ? (
        filteredItems.map((item) => (
          <GearFacetItemRow
            key={item.value}
            item={item}
            countUnit={countUnit}
            selected={value === item.value}
            onSelect={handleSelect}
          />
        ))
      ) : (
        <p className="px-2.5 py-4 text-center font-sans text-xs text-muted-foreground">
          No matching {label.toLowerCase()} found.
        </p>
      )}
    </GearFacetPopover>
  );
}
