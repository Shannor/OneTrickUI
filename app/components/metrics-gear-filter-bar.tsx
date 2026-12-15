import { Check, ChevronDown, LayoutGrid, Search, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import {
  type MetricsGearFilterOptions,
  type MetricsGearFilterSelection,
  type MetricsGearSlotOptions,
  hasActiveMetricsGearFilter,
} from '~/lib/metrics-gear-filters';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

const SEARCH_VISIBLE_THRESHOLD = 6;

type WeaponBrowseTab = 'weapons' | 'types';

interface GearFacetItem {
  value: string;
  label: string;
  subtitle?: string;
  icon?: string;
  tierType?: number;
  matchCount: number;
}

interface GearFacetPickerProps {
  label: string;
  allLabel: string;
  searchPlaceholder: string;
  value: string;
  items: GearFacetItem[];
  onValueChange: (value: string) => void;
}

interface SlotWeaponFilterPickerProps {
  slotLabel: string;
  allLabel: string;
  searchPlaceholder: string;
  weaponValue: string;
  weaponTypeValue: string;
  slotOptions: MetricsGearSlotOptions;
  onWeaponChange: (itemHash: string) => void;
  onWeaponTypeChange: (typeName: string) => void;
  onClearSlot: () => void;
}

function formatMatchCount(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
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
}): {
  prefix: string;
  text: string;
  icon?: string;
  rarityClass?: string;
  isActive: boolean;
} {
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

function GearFacetItemRow({
  item,
  selected,
  onSelect,
}: {
  item: GearFacetItem;
  selected: boolean;
  onSelect: (value: string) => void;
}) {
  const iconUrl = setBungieUrl(item.icon);
  const rarityClass = getWeaponRarityClass({ tierType: item.tierType });

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(item.value)}
      className={cn(
        'flex min-h-11 w-full touch-manipulation items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:py-1.5',
        selected && 'bg-accent/70',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {iconUrl && (
          <img
            src={iconUrl}
            alt=""
            className="size-6 shrink-0 rounded object-cover"
          />
        )}
        <span className="flex min-w-0 flex-col">
          <span
            className={cn(
              'truncate font-sans font-medium text-foreground',
              rarityClass,
            )}
          >
            {item.label}
          </span>
          {item.subtitle && (
            <span className="truncate font-sans text-xs text-muted-foreground">
              {item.subtitle}
            </span>
          )}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        <span className="font-sans text-xs tabular-nums text-muted-foreground">
          {formatMatchCount(item.matchCount)}
        </span>
        {selected && (
          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
        )}
      </span>
    </button>
  );
}

function AllItemsOptionRow({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="mb-1 border-b border-border/60 pb-1">
      <button
        type="button"
        role="option"
        aria-selected={selected}
        onClick={onSelect}
        className={cn(
          'flex min-h-11 w-full touch-manipulation items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:py-1.5',
          selected && 'bg-accent/70 font-medium',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded border',
              selected
                ? 'border-primary/40 bg-primary/15 text-primary'
                : 'border-border/70 bg-secondary/60 text-muted-foreground',
            )}
            aria-hidden="true"
          >
            <LayoutGrid className="size-3.5" />
          </span>
          <span className="truncate font-sans font-medium text-foreground">
            {label}
          </span>
        </span>
        {selected ? (
          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <span
            aria-hidden="true"
            className="shrink-0 font-sans text-xs text-muted-foreground"
          >
            Show all
          </span>
        )}
      </button>
    </div>
  );
}

function SlotWeaponOptionsList({
  isSearching,
  activeTab,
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
  weaponValue: string;
  weaponTypeValue: string;
  weaponItems: GearFacetItem[];
  weaponTypeItems: GearFacetItem[];
  filteredWeaponItems: GearFacetItem[];
  filteredTypeItems: GearFacetItem[];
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
  onWeaponChange,
  onWeaponTypeChange,
  onClearSlot,
}: SlotWeaponFilterPickerProps) {
  const weaponItems = useMemo<GearFacetItem[]>(
    () =>
      slotOptions.weapons.map((item) => ({
        value: item.itemHash,
        label: item.name,
        subtitle: item.itemTypeDisplayName,
        icon: item.icon,
        tierType: item.tierType,
        matchCount: item.matchCount,
      })),
    [slotOptions.weapons],
  );

  const weaponTypeItems = useMemo<GearFacetItem[]>(
    () =>
      slotOptions.weaponTypes.map((item) => ({
        value: item.name,
        label: item.name,
        matchCount: item.matchCount,
      })),
    [slotOptions.weaponTypes],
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
  const listId = useId();
  const searchId = useId();

  const selectedWeapon = useMemo(
    () => weaponItems.find((item) => item.value === weaponValue),
    [weaponItems, weaponValue],
  );
  const selectedWeaponType = useMemo(
    () => weaponTypeItems.find((item) => item.value === weaponTypeValue),
    [weaponTypeItems, weaponTypeValue],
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
    weaponItems.length + weaponTypeItems.length >= SEARCH_VISIBLE_THRESHOLD;
  const showTabs =
    !isSearching && weaponItems.length > 0 && weaponTypeItems.length > 0;
  const triggerDisplay = getSlotTriggerDisplay({
    slotLabel,
    allLabel,
    selectedWeapon,
    selectedWeaponType,
  });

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
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filter by ${slotLabel}`}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          className={cn(
            'inline-flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9 sm:w-auto sm:min-w-[11.5rem] sm:max-w-[16rem] sm:py-1.5',
            triggerDisplay.isActive
              ? 'border-primary/50 bg-primary/10 text-foreground'
              : 'border-input bg-background text-foreground hover:bg-secondary/40',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {triggerDisplay.icon && (
              <img
                src={triggerDisplay.icon}
                alt=""
                className="size-5 shrink-0 rounded object-cover"
              />
            )}
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="shrink-0 font-sans text-xs font-medium text-muted-foreground">
                {triggerDisplay.prefix}
              </span>
              <span
                className={cn(
                  'truncate font-sans font-medium',
                  triggerDisplay.isActive
                    ? (triggerDisplay.rarityClass ?? 'text-foreground')
                    : 'text-muted-foreground',
                )}
              >
                {triggerDisplay.text}
              </span>
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        collisionPadding={12}
        className="flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 overflow-hidden p-2 font-sans"
      >
        {showSearch && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 pl-8 font-sans text-sm"
            />
          </div>
        )}

        {showTabs && (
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
        )}

        <div
          id={listId}
          role="listbox"
          aria-label={slotLabel}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain"
        >
          <AllItemsOptionRow
            label={allLabel}
            selected={!weaponValue && !weaponTypeValue}
            onSelect={handleClear}
          />

          <SlotWeaponOptionsList
            isSearching={isSearching}
            activeTab={activeTab}
            weaponValue={weaponValue}
            weaponTypeValue={weaponTypeValue}
            weaponItems={weaponItems}
            weaponTypeItems={weaponTypeItems}
            filteredWeaponItems={filteredWeaponItems}
            filteredTypeItems={filteredTypeItems}
            onSelectWeapon={handleSelectWeapon}
            onSelectWeaponType={handleSelectWeaponType}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function GearFacetPicker({
  label,
  allLabel,
  searchPlaceholder,
  value,
  items,
  onValueChange,
}: GearFacetPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();
  const searchId = useId();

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

  const showSearch = items.length >= SEARCH_VISIBLE_THRESHOLD;
  const selectedIconUrl = setBungieUrl(selectedItem?.icon);
  const selectedRarityClass = selectedItem
    ? getWeaponRarityClass({ tierType: selectedItem.tierType })
    : undefined;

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
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filter by ${label}`}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          className={cn(
            'inline-flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9 sm:w-auto sm:min-w-[11.5rem] sm:max-w-[16rem] sm:py-1.5',
            selectedItem
              ? 'border-primary/50 bg-primary/10 text-foreground'
              : 'border-input bg-background text-foreground hover:bg-secondary/40',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selectedIconUrl && (
              <img
                src={selectedIconUrl}
                alt=""
                className="size-5 shrink-0 rounded object-cover"
              />
            )}
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="shrink-0 font-sans text-xs font-medium text-muted-foreground">
                {label}:
              </span>
              <span
                className={cn(
                  'truncate font-sans font-medium',
                  selectedItem
                    ? (selectedRarityClass ?? 'text-foreground')
                    : 'text-muted-foreground',
                )}
              >
                {selectedItem ? selectedItem.label : allLabel}
              </span>
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        collisionPadding={12}
        className="flex max-h-[min(24rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 overflow-hidden p-2 font-sans"
      >
        {showSearch && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 pl-8 font-sans text-sm"
            />
          </div>
        )}

        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain"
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
                selected={value === item.value}
                onSelect={handleSelect}
              />
            ))
          ) : (
            <p className="px-2.5 py-4 text-center font-sans text-xs text-muted-foreground">
              No matching {label.toLowerCase()} found.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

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

  const hasKinetic =
    options.kinetic.weapons.length > 0 ||
    options.kinetic.weaponTypes.length > 0;
  const hasEnergy =
    options.energy.weapons.length > 0 || options.energy.weaponTypes.length > 0;
  const hasPower =
    options.power.weapons.length > 0 || options.power.weaponTypes.length > 0;

  if (!hasKinetic && !hasEnergy && !hasPower && exoticArmorItems.length === 0) {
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
