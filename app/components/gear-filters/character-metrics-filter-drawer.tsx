import { SlidersHorizontal, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import type { GearFilterPreview } from '~/hooks/use-metrics-gear-filters';
import { useIsMobile } from '~/hooks/use-mobile';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearCountUnit,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  type WeaponFilterChanges,
  applyWeaponFilterChanges,
  formatGearCount,
  parseGearFilters,
} from '~/lib/gear-filters';
import {
  EMPTY_METRICS_WEAPON_FRAME_SELECTION,
  type MetricsWeaponFrameSelection,
} from '~/lib/metrics-url-filters';
import type { WeaponTypeBreakdown } from '~/lib/metrics-weapon-frames';

import { GearFacetPicker } from './gear-facet-picker';
import {
  type SlotWeaponTypeFrames,
  type WeaponTypeFrameOption,
  getGearChips,
  rollLabel,
  serializeGearFilters,
} from './gear-filter-chips';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';
import {
  FilterField,
  SlotTypeFrameFields,
  WeaponBreakdownFields,
} from './weapon-breakdown-fields';

export type { SlotWeaponTypeFrames, WeaponTypeFrameOption };

export interface CharacterMetricsFilterDrawerProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  countUnit?: GearCountUnit;
  totalMatches?: number;
  matchedCount?: number;
  preview?: (filters: GearFilterSelection) => GearFilterPreview;
  weaponTypes?: WeaponTypeBreakdown[];
  breakdown?: MetricsWeaponFrameSelection;
  slotTypeFrames?: SlotWeaponTypeFrames;
  apply: (
    filters: GearFilterSelection,
    breakdown: MetricsWeaponFrameSelection,
  ) => void;
}

type FilterMode = 'gear' | 'breakdown';

interface FilterDraft {
  mode: FilterMode;
  filters: GearFilterSelection;
  breakdown: MetricsWeaponFrameSelection;
}

const emptyGearFilters = parseGearFilters(new URLSearchParams());

function WeaponSlotFields({
  slot,
  filters,
  options,
  countUnit,
  onChange,
}: {
  slot: GearWeaponSlot;
  filters: GearFilterSelection;
  options: GearSlotOptions;
  countUnit: GearCountUnit;
  onChange: (changes: WeaponFilterChanges) => void;
}) {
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

function OtherGearFields({
  filters,
  options,
  countUnit,
  onChange,
}: {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  countUnit: GearCountUnit;
  onChange: (changes: Partial<GearFilterSelection>) => void;
}) {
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

function GearFilterFields({
  filters,
  options,
  availableSlots,
  countUnit,
  legacyLabel,
  onWeaponsChange,
  onOtherGearChange,
}: {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  availableSlots: readonly GearWeaponSlot[];
  countUnit: GearCountUnit;
  legacyLabel?: string;
  onWeaponsChange: (changes: WeaponFilterChanges) => void;
  onOtherGearChange: (changes: Partial<GearFilterSelection>) => void;
}) {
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

export function CharacterMetricsFilterDrawer({
  filters,
  options,
  countUnit = 'match',
  totalMatches,
  matchedCount,
  preview,
  weaponTypes: weaponTypesProp,
  breakdown: breakdownProp,
  slotTypeFrames,
  apply,
}: CharacterMetricsFilterDrawerProps) {
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState<FilterDraft | null>(null);
  const isSlotBreakdownMode = slotTypeFrames !== undefined;
  const hasSlotTypeFrameOptions =
    isSlotBreakdownMode &&
    GEAR_WEAPON_SLOTS.some(
      (slot) => (slotTypeFrames[slot]?.length ?? 0) > 0,
    );
  const hasMetricsBreakdown =
    weaponTypesProp !== undefined ||
    (breakdownProp !== undefined && !isSlotBreakdownMode);
  const hasBreakdownTab = hasMetricsBreakdown || hasSlotTypeFrameOptions;
  const weaponTypes = weaponTypesProp ?? [];
  const breakdown = breakdownProp ?? EMPTY_METRICS_WEAPON_FRAME_SELECTION;
  const editingMetricsBreakdown =
    hasMetricsBreakdown && draft?.mode === 'breakdown';
  const editingBreakdown = hasBreakdownTab && draft?.mode === 'breakdown';
  const gearDraft =
    draft && (!editingMetricsBreakdown ? draft.filters : undefined);
  const result = useMemo(
    () => gearDraft && preview?.(gearDraft),
    [gearDraft, preview],
  );
  const draftOptions = result?.options ?? options;
  const activeFilters = gearDraft ?? emptyGearFilters;
  const activeBreakdown =
    draft && (editingMetricsBreakdown || isSlotBreakdownMode)
      ? draft.breakdown
      : EMPTY_METRICS_WEAPON_FRAME_SELECTION;
  const breakdownType = weaponTypes.find(
    ({ name }) => name === activeBreakdown.weaponType,
  );
  const breakdownFrame = breakdownType?.frames.find(
    ({ name }) => name === activeBreakdown.frame,
  );
  const breakdownGames = activeBreakdown.frame
    ? breakdownFrame?.games
    : breakdownType?.games;
  const pending = serializeGearFilters(activeFilters);
  const hasSlotFrameSelection = GEAR_WEAPON_SLOTS.some((slot) =>
    Boolean(filters[`${slot}Frame`]),
  );
  const draftHasSlotBreakdown =
    GEAR_WEAPON_SLOTS.some((slot) =>
      Boolean(activeFilters[`${slot}Type`] || activeFilters[`${slot}Frame`]),
    ) || Boolean(activeBreakdown.weaponType);
  const editingSlotBreakdown = editingBreakdown && isSlotBreakdownMode;
  const resetDisabled = (() => {
    if (editingMetricsBreakdown) return !activeBreakdown.weaponType;
    if (editingSlotBreakdown) return !draftHasSlotBreakdown;
    return !pending;
  })();
  const resetLabel =
    editingMetricsBreakdown || editingSlotBreakdown
      ? 'Reset breakdown'
      : 'Reset gear';
  const dirty =
    draft !== null &&
    (!editingMetricsBreakdown ||
      Boolean(breakdownType || breakdown.weaponType)) &&
    (pending !== serializeGearFilters(filters) ||
      activeBreakdown.weaponType !== breakdown.weaponType ||
      activeBreakdown.frame !== breakdown.frame);
  const chips = getGearChips(filters, options, slotTypeFrames).map(
    ({ clear, ...chip }) => ({
      ...chip,
      onRemove: () =>
        apply({ ...filters, ...clear }, EMPTY_METRICS_WEAPON_FRAME_SELECTION),
    }),
  );
  if (breakdown.weaponType) {
    chips.push({
      key: 'weaponBreakdown',
      group: 'Breakdown',
      label: [breakdown.weaponType, breakdown.frame]
        .filter(Boolean)
        .join(' · '),
      removeLabel: 'Remove weapon breakdown',
      onRemove: () => apply(filters, EMPTY_METRICS_WEAPON_FRAME_SELECTION),
    });
  }
  const activeCount = chips.length;
  const legacy =
    draft &&
    options.intrinsicFrames?.find(
      ({ value }) => value === draft.filters.intrinsicFrame,
    );

  const availableSlots = GEAR_WEAPON_SLOTS.filter((slot) => {
    const { weapons, weaponTypes } = draftOptions[slot];
    return weapons.length || weaponTypes.length;
  });

  function updateWeapons(changes: WeaponFilterChanges) {
    setDraft((previous) => {
      if (!previous) return previous;
      const nextFilters = applyWeaponFilterChanges(previous.filters, changes);
      const changed =
        serializeGearFilters(nextFilters) !==
        serializeGearFilters(previous.filters);
      return {
        ...previous,
        filters: nextFilters,
        breakdown:
          isSlotBreakdownMode && changed
            ? EMPTY_METRICS_WEAPON_FRAME_SELECTION
            : previous.breakdown,
      };
    });
  }

  function updateOtherGear(changes: Partial<GearFilterSelection>) {
    setDraft((previous) => {
      if (!previous) return previous;
      const nextFilters = { ...previous.filters, ...changes };
      const changed =
        serializeGearFilters(nextFilters) !==
        serializeGearFilters(previous.filters);
      return {
        ...previous,
        filters: nextFilters,
        breakdown:
          isSlotBreakdownMode && changed
            ? EMPTY_METRICS_WEAPON_FRAME_SELECTION
            : previous.breakdown,
      };
    });
  }

  function applyDraft() {
    if (!draft || !dirty) return;
    apply(activeFilters, activeBreakdown);
    setDraft(null);
  }

  return (
    <div
      role="group"
      aria-label="Gear filters"
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Sheet
          open={draft !== null}
          onOpenChange={(open) =>
            setDraft(
              open
                ? {
                    mode:
                      breakdown.weaponType ||
                      (hasSlotTypeFrameOptions && hasSlotFrameSelection)
                        ? 'breakdown'
                        : 'gear',
                    filters,
                    breakdown,
                  }
                : null,
            )
          }
        >
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={
                activeCount
                  ? `Gear filters, ${activeCount} active`
                  : 'Gear filters'
              }
              className="min-h-11 gap-2 sm:min-h-9"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Gear filters
              {activeCount > 0 && (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs tabular-nums text-primary">
                  {activeCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            className={
              isMobile
                ? 'flex max-h-[88dvh] w-full flex-col gap-0 rounded-t-2xl p-0'
                : 'flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg'
            }
            aria-describedby={undefined}
          >
            <SheetHeader className="shrink-0 border-b border-border/70 px-4 pb-3 pr-12 pt-4 text-left sm:px-6 sm:py-5 sm:pr-12">
              <SheetTitle>Gear filters</SheetTitle>
            </SheetHeader>
            {draft && (
              <>
                {hasBreakdownTab ? (
                  <Tabs
                    value={draft.mode}
                    onValueChange={(mode) =>
                      setDraft({
                        ...draft,
                        mode: mode === 'breakdown' ? 'breakdown' : 'gear',
                      })
                    }
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    <TabsList
                      aria-label="Gear filter mode"
                      className="mx-4 mt-3 grid w-auto shrink-0 grid-cols-2 sm:mx-6"
                    >
                      <TabsTrigger value="gear">Gear</TabsTrigger>
                      <TabsTrigger
                        value="breakdown"
                        disabled={
                          !hasSlotTypeFrameOptions &&
                          weaponTypes.length === 0 &&
                          !breakdown.weaponType
                        }
                      >
                        Weapon breakdown
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent
                      value="gear"
                      className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain px-4 sm:px-6"
                    >
                      {(!preview || result) && (
                        <GearFilterFields
                          filters={draft.filters}
                          options={draftOptions}
                          availableSlots={availableSlots}
                          countUnit={countUnit}
                          legacyLabel={legacy?.label}
                          onWeaponsChange={updateWeapons}
                          onOtherGearChange={updateOtherGear}
                        />
                      )}
                    </TabsContent>
                    <TabsContent
                      value="breakdown"
                      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6"
                    >
                      {isSlotBreakdownMode && slotTypeFrames ? (
                        <SlotTypeFrameFields
                          slotTypeFrames={slotTypeFrames}
                          filters={draft.filters}
                          countUnit={countUnit}
                          onChange={updateWeapons}
                        />
                      ) : (
                        <WeaponBreakdownFields
                          types={weaponTypes}
                          selection={draft.breakdown}
                          countUnit={countUnit}
                          onChange={(nextBreakdown) =>
                            setDraft({ ...draft, breakdown: nextBreakdown })
                          }
                        />
                      )}
                    </TabsContent>
                  </Tabs>
                ) : (
                  <div className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain px-4 sm:px-6">
                    {(!preview || result) && (
                      <GearFilterFields
                        filters={draft.filters}
                        options={draftOptions}
                        availableSlots={availableSlots}
                        countUnit={countUnit}
                        legacyLabel={legacy?.label}
                        onWeaponsChange={updateWeapons}
                        onOtherGearChange={updateOtherGear}
                      />
                    )}
                  </div>
                )}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
                  <div>
                    {result && totalMatches !== undefined && (
                      <p
                        role="status"
                        className="text-sm font-semibold tabular-nums"
                      >
                        {`${result.matchCount} of ${formatGearCount(totalMatches, countUnit)}`}
                      </p>
                    )}
                    {editingMetricsBreakdown && (
                      <p
                        role="status"
                        className="text-sm font-semibold tabular-nums"
                      >
                        {activeBreakdown.weaponType
                          ? formatGearCount(breakdownGames ?? 0, countUnit)
                          : 'Choose a weapon type'}
                      </p>
                    )}
                    {!preview && !editingMetricsBreakdown && dirty && (
                      <p className="text-xs text-muted-foreground">
                        Option counts reflect applied filters.
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 px-2 text-xs text-muted-foreground"
                      disabled={resetDisabled}
                      onClick={() => {
                        if (editingMetricsBreakdown) {
                          setDraft({
                            ...draft,
                            breakdown: EMPTY_METRICS_WEAPON_FRAME_SELECTION,
                          });
                        } else if (editingSlotBreakdown) {
                          setDraft({
                            ...draft,
                            filters: applyWeaponFilterChanges(draft.filters, {
                              kineticType: '',
                              kineticFrame: '',
                              energyType: '',
                              energyFrame: '',
                              powerType: '',
                              powerFrame: '',
                            }),
                            breakdown: EMPTY_METRICS_WEAPON_FRAME_SELECTION,
                          });
                        } else {
                          setDraft({ ...draft, filters: emptyGearFilters });
                        }
                      }}
                    >
                      {resetLabel}
                    </Button>
                  </div>
                  <Button type="button" disabled={!dirty} onClick={applyDraft}>
                    Apply filters
                  </Button>
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
        {!breakdown.weaponType &&
          matchedCount !== undefined &&
          totalMatches !== undefined && (
            <span className="text-xs font-medium tabular-nums text-muted-foreground">
              {matchedCount} of {formatGearCount(totalMatches, countUnit)}
            </span>
          )}
      </div>
      {chips.length > 0 && (
        <div className="flex min-w-0 flex-wrap gap-2">
          {chips.map(({ key, group, label, removeLabel, onRemove }) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant="outline"
              className="min-h-9 max-w-full gap-1.5 rounded-full border-primary/40 bg-primary/10 px-2.5 text-xs"
              aria-label={removeLabel ?? `Remove ${group} ${label}`}
              onClick={onRemove}
            >
              <span className="font-semibold text-primary">{group}</span>
              <span className="truncate">{label}</span>
              <X
                className="size-3 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
