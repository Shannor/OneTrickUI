import { useMemo, useState } from 'react';
import type {
  GearCountUnit,
  GearFacetItem,
  GearSlotOptions,
} from '~/lib/gear-filters';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import {
  GEAR_FACET_SEARCH_THRESHOLD,
  GearFacetPopover,
  type GearFacetTriggerDisplay,
} from './gear-facet-popover';
import { AllItemsOptionRow, GearFacetItemRow } from './gear-facet-rows';

type WeaponBrowseTab = 'weapons' | 'types';

export interface SlotWeaponFilterPickerProps {
  slotLabel: string;
  allLabel: string;
  searchPlaceholder: string;
  weaponValue: string;
  weaponTypeValue: string;
  slotOptions: GearSlotOptions;
  countUnit: GearCountUnit;
  asField?: boolean;
  allowWeaponTypes?: boolean;
  onWeaponChange: (itemHash: string) => void;
  onWeaponTypeChange: (typeName: string) => void;
  onClearSlot: () => void;
}

function getInitialWeaponTab(
  weaponTypeValue: string,
  weaponCount: number,
  typeCount: number,
): WeaponBrowseTab {
  if (weaponTypeValue && typeCount > 0) {
    return 'types';
  }
  if (weaponCount === 0 && typeCount > 0) {
    return 'types';
  }
  return 'weapons';
}

function getSlotTriggerDisplay({
  slotLabel,
  allLabel,
  selectedWeapon,
  selectedWeaponType,
}: {
  slotLabel: string;
  allLabel: string;
  selectedWeapon?: GearFacetItem;
  selectedWeaponType?: GearFacetItem;
}): GearFacetTriggerDisplay {
  if (selectedWeapon) {
    return {
      prefix: `${slotLabel}:`,
      text: selectedWeapon.label,
      icon: setBungieUrl(selectedWeapon.icon),
      rarityClass: getWeaponRarityClass({ tierType: selectedWeapon.tierType }),
      isActive: true,
    };
  }
  if (selectedWeaponType) {
    return {
      prefix: `${slotLabel}:`,
      text: selectedWeaponType.label,
      isActive: true,
    };
  }
  return {
    prefix: `${slotLabel}:`,
    text: allLabel,
    isActive: false,
  };
}

function SlotWeaponOptionsList({
  isSearching,
  activeTab,
  countUnit,
  weaponValue,
  weaponTypeValue,
  weaponItems,
  weaponTypeItems,
  filteredWeaponItems,
  filteredTypeItems,
  onSelectWeapon,
  onSelectWeaponType,
}: {
  isSearching: boolean;
  activeTab: WeaponBrowseTab;
  countUnit: GearCountUnit;
  weaponValue: string;
  weaponTypeValue: string;
  weaponItems: readonly GearFacetItem[];
  weaponTypeItems: readonly GearFacetItem[];
  filteredWeaponItems: readonly GearFacetItem[];
  filteredTypeItems: readonly GearFacetItem[];
  onSelectWeapon: (itemHash: string) => void;
  onSelectWeaponType: (typeName: string) => void;
}) {
  if (isSearching) {
    if (filteredTypeItems.length === 0 && filteredWeaponItems.length === 0) {
      return (
        <p className="px-2.5 py-4 text-center font-sans text-xs text-muted-foreground">
          No matching weapons or weapon types found.
        </p>
      );
    }

    return (
      <>
        {filteredTypeItems.length > 0 && (
          <div
            role="group"
            aria-label="Weapon Types"
            className="flex flex-col gap-0.5 pt-1"
          >
            <span className="px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Weapon Types
            </span>
            {filteredTypeItems.map((item) => (
              <GearFacetItemRow
                key={`type:${item.value}`}
                item={item}
                countUnit={countUnit}
                selected={weaponTypeValue === item.value}
                onSelect={onSelectWeaponType}
              />
            ))}
          </div>
        )}

        {filteredWeaponItems.length > 0 && (
          <div
            role="group"
            aria-label="Weapons"
            className="flex flex-col gap-0.5 pt-1"
          >
            <span className="px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Weapons
            </span>
            {filteredWeaponItems.map((item) => (
              <GearFacetItemRow
                key={`weapon:${item.value}`}
                item={item}
                countUnit={countUnit}
                selected={weaponValue === item.value}
                onSelect={onSelectWeapon}
              />
            ))}
          </div>
        )}
      </>
    );
  }

  if (activeTab === 'types') {
    return (
      <>
        {weaponTypeItems.map((item) => (
          <GearFacetItemRow
            key={`type:${item.value}`}
            item={item}
            countUnit={countUnit}
            selected={weaponTypeValue === item.value}
            onSelect={onSelectWeaponType}
          />
        ))}
      </>
    );
  }

  return (
    <>
      {weaponItems.map((item) => (
        <GearFacetItemRow
          key={`weapon:${item.value}`}
          item={item}
          countUnit={countUnit}
          selected={weaponValue === item.value}
          onSelect={onSelectWeapon}
        />
      ))}
    </>
  );
}

export function SlotWeaponFilterPicker({
  slotLabel,
  allLabel,
  searchPlaceholder,
  weaponValue,
  weaponTypeValue,
  slotOptions,
  countUnit,
  asField,
  allowWeaponTypes = true,
  onWeaponChange,
  onWeaponTypeChange,
  onClearSlot,
}: SlotWeaponFilterPickerProps) {
  const { weapons: weaponItems, weaponTypes: rawWeaponTypeItems } = slotOptions;
  const weaponTypeItems = useMemo(
    () => (allowWeaponTypes ? rawWeaponTypeItems : []),
    [allowWeaponTypes, rawWeaponTypeItems],
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<WeaponBrowseTab>(() =>
    getInitialWeaponTab(
      weaponTypeValue,
      weaponItems.length,
      weaponTypeItems.length,
    ),
  );

  const selectedWeapon = useMemo(
    () => weaponItems.find((item) => item.value === weaponValue),
    [weaponItems, weaponValue],
  );
  const selectedWeaponType = useMemo(
    () => rawWeaponTypeItems.find((item) => item.value === weaponTypeValue),
    [rawWeaponTypeItems, weaponTypeValue],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const filteredWeaponItems = useMemo(() => {
    if (!normalizedQuery) {
      return weaponItems;
    }
    return weaponItems.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.subtitle?.toLowerCase().includes(normalizedQuery),
    );
  }, [weaponItems, normalizedQuery]);

  const filteredTypeItems = useMemo(() => {
    if (!normalizedQuery) {
      return weaponTypeItems;
    }
    return weaponTypeItems.filter((item) =>
      item.label.toLowerCase().includes(normalizedQuery),
    );
  }, [weaponTypeItems, normalizedQuery]);

  if (weaponItems.length === 0 && weaponTypeItems.length === 0) {
    return null;
  }

  const showSearch =
    weaponItems.length + weaponTypeItems.length >= GEAR_FACET_SEARCH_THRESHOLD;
  const showTabs =
    !isSearching && weaponItems.length > 0 && weaponTypeItems.length > 0;

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setActiveTab(
        getInitialWeaponTab(
          weaponTypeValue,
          weaponItems.length,
          weaponTypeItems.length,
        ),
      );
    } else {
      setQuery('');
    }
  }

  function handleSelectWeapon(itemHash: string) {
    onWeaponChange(itemHash);
    setOpen(false);
    setQuery('');
  }

  function handleSelectWeaponType(typeName: string) {
    onWeaponTypeChange(typeName);
    setOpen(false);
    setQuery('');
  }

  function handleClear() {
    onClearSlot();
    setOpen(false);
    setQuery('');
  }

  return (
    <GearFacetPopover
      open={open}
      onOpenChange={handleOpenChange}
      triggerAriaLabel={`Filter by ${slotLabel}`}
      listboxLabel={slotLabel}
      trigger={getSlotTriggerDisplay({
        slotLabel,
        allLabel,
        selectedWeapon,
        selectedWeaponType,
      })}
      showSearch={showSearch}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder={searchPlaceholder}
      asField={asField}
      headerSlot={
        showTabs && (
          <div
            role="group"
            aria-label={`${slotLabel} filter mode`}
            className="grid grid-cols-2 gap-1 rounded-md border border-border bg-secondary/40 p-0.5"
          >
            <button
              type="button"
              aria-pressed={activeTab === 'weapons'}
              onClick={() => setActiveTab('weapons')}
              className={cn(
                'min-h-9 touch-manipulation rounded px-2 py-1 font-sans text-xs font-medium transition-colors sm:min-h-7',
                activeTab === 'weapons'
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Weapons ({weaponItems.length})
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'types'}
              onClick={() => setActiveTab('types')}
              className={cn(
                'min-h-9 touch-manipulation rounded px-2 py-1 font-sans text-xs font-medium transition-colors sm:min-h-7',
                activeTab === 'types'
                  ? 'bg-primary font-semibold text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Types ({weaponTypeItems.length})
            </button>
          </div>
        )
      }
    >
      <AllItemsOptionRow
        label={allLabel}
        selected={!weaponValue && !weaponTypeValue}
        onSelect={handleClear}
      />

      <SlotWeaponOptionsList
        isSearching={isSearching}
        activeTab={activeTab}
        countUnit={countUnit}
        weaponValue={weaponValue}
        weaponTypeValue={weaponTypeValue}
        weaponItems={weaponItems}
        weaponTypeItems={weaponTypeItems}
        filteredWeaponItems={filteredWeaponItems}
        filteredTypeItems={filteredTypeItems}
        onSelectWeapon={handleSelectWeapon}
        onSelectWeaponType={handleSelectWeaponType}
      />
    </GearFacetPopover>
  );
}
