import { SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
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
  type GearFacetItem,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  type WeaponFilterChanges,
  applyWeaponFilterChanges,
  formatGearCount,
  parseGearFilters,
  writeGearFilters,
} from '~/lib/gear-filters';
import {
  EMPTY_METRICS_WEAPON_FRAME_SELECTION,
  type MetricsWeaponFrameSelection,
} from '~/lib/metrics-url-filters';
import type { WeaponTypeBreakdown } from '~/lib/metrics-weapon-frames';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

interface CharacterMetricsFilterDrawerProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  totalMatches: number;
  matchedCount: number;
  preview: (filters: GearFilterSelection) => GearFilterPreview;
  weaponTypes: WeaponTypeBreakdown[];
  breakdown: MetricsWeaponFrameSelection;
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
  onChange,
}: {
  slot: GearWeaponSlot;
  filters: GearFilterSelection;
  options: GearSlotOptions;
  onChange: (changes: WeaponFilterChanges) => void;
}) {
  const label = GEAR_WEAPON_SLOT_LABELS[slot];
  const typeKey = `${slot}Type` as const;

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
          countUnit="match"
          asField
          onWeaponChange={(hash) => onChange({ [slot]: hash, [typeKey]: '' })}
          onWeaponTypeChange={(type) =>
            onChange({ [slot]: '', [typeKey]: type })
          }
          onClearSlot={() => onChange({ [slot]: '', [typeKey]: '' })}
        />
      </FilterField>
    </section>
  );
}

function rollLabel(
  roll: NonNullable<GearFilterOptions['weaponRolls']>[number],
) {
  return roll.traitPerks.map(({ name }) => name).join(' + ');
}

function OtherGearFields({
  filters,
  options,
  onChange,
}: {
  filters: GearFilterSelection;
  options: GearFilterOptions;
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
            countUnit="match"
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
            countUnit="match"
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
            countUnit="match"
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

function WeaponBreakdownFields({
  types,
  selection,
  onChange,
}: {
  types: WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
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
              countUnit="match"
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
              countUnit="match"
              asField
              onValueChange={(frame) => onChange({ ...selection, frame })}
            />
          </FilterField>
        )}
      </div>
    </section>
  );
}

function FilterField({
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

function getGearChips(
  filters: GearFilterSelection,
  options: GearFilterOptions,
) {
  const chips: {
    key: string;
    group: string;
    label: string;
    removeLabel?: string;
    clear: Partial<GearFilterSelection>;
  }[] = [];

  for (const slot of GEAR_WEAPON_SLOTS) {
    const group = GEAR_WEAPON_SLOT_LABELS[slot];
    const typeKey = `${slot}Type` as const;
    const frameKey = `${slot}Frame` as const;
    const { weapons, frames } = options[slot];
    const weapon = weapons.find(({ value }) => value === filters[slot]);
    const frame = frames?.find(({ value }) => value === filters[frameKey]);

    if (weapon || filters[slot] || filters[typeKey]) {
      chips.push({
        key: slot,
        group,
        label:
          weapon?.label ??
          (filters[slot] ? `Weapon ${filters[slot]}` : filters[typeKey]),
        clear: applyWeaponFilterChanges(filters, { [slot]: '', [typeKey]: '' }),
      });
    }
    if (frame || filters[frameKey]) {
      chips.push({
        key: frameKey,
        group,
        label: frame?.label ?? `Frame ${filters[frameKey]}`,
        clear: { [frameKey]: '' },
      });
    }
  }

  const legacy = options.intrinsicFrames?.find(
    ({ value }) => value === filters.intrinsicFrame,
  );
  const exotic = options.exoticArmor.find(
    ({ value }) => value === filters.exoticArmor,
  );
  const roll = options.weaponRolls?.find(
    ({ rollKey }) => rollKey === filters.weaponRoll,
  );

  if (legacy || filters.intrinsicFrame)
    chips.push({
      key: 'intrinsicFrame',
      group: 'Frame',
      label: legacy?.label ?? `Frame ${filters.intrinsicFrame}`,
      clear: { intrinsicFrame: '' },
    });
  if (exotic || filters.exoticArmor)
    chips.push({
      key: 'exoticArmor',
      group: 'Armor',
      label: exotic?.label ?? `Armor ${filters.exoticArmor}`,
      clear: { exoticArmor: '' },
    });
  if (filters.traitPerk)
    chips.push({
      key: 'traitPerk',
      group: 'Perk',
      label: filters.traitPerk,
      clear: { traitPerk: '' },
    });
  if (roll)
    chips.push({
      key: 'weaponRoll',
      group: 'Roll',
      label: rollLabel(roll),
      removeLabel: 'Clear selected roll',
      clear: { weaponRoll: '' },
    });

  return chips;
}

function serializeGearFilters(filters: GearFilterSelection) {
  const params = new URLSearchParams();
  writeGearFilters(params, filters);
  return params.toString();
}

export function CharacterMetricsFilterDrawer({
  filters,
  options,
  totalMatches,
  matchedCount,
  preview,
  weaponTypes,
  breakdown,
  apply,
}: CharacterMetricsFilterDrawerProps) {
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState<FilterDraft | null>(null);
  const editingBreakdown = draft?.mode === 'breakdown';
  const gearDraft = draft?.mode === 'gear' ? draft.filters : undefined;
  const result = useMemo(
    () => gearDraft && preview(gearDraft),
    [gearDraft, preview],
  );
  const activeFilters = gearDraft ?? emptyGearFilters;
  const activeBreakdown = editingBreakdown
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
  const dirty =
    draft !== null &&
    (!editingBreakdown || Boolean(breakdownType || breakdown.weaponType)) &&
    (pending !== serializeGearFilters(filters) ||
      activeBreakdown.weaponType !== breakdown.weaponType ||
      activeBreakdown.frame !== breakdown.frame);
  const chips = getGearChips(filters, options).map(({ clear, ...chip }) => ({
    ...chip,
    onRemove: () => apply({ ...filters, ...clear }, breakdown),
  }));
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

  const availableSlots = result
    ? GEAR_WEAPON_SLOTS.filter((slot) => {
        const { weapons, weaponTypes } = result.options[slot];
        return weapons.length || weaponTypes.length;
      })
    : [];

  function updateWeapons(changes: WeaponFilterChanges) {
    setDraft(
      (previous) =>
        previous && {
          ...previous,
          filters: applyWeaponFilterChanges(previous.filters, changes),
        },
    );
  }

  function updateOtherGear(changes: Partial<GearFilterSelection>) {
    setDraft(
      (previous) =>
        previous && {
          ...previous,
          filters: { ...previous.filters, ...changes },
        },
    );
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
                    mode: breakdown.weaponType ? 'breakdown' : 'gear',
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
                    aria-label="Metrics gear mode"
                    className="mx-4 mt-3 grid w-auto shrink-0 grid-cols-2 sm:mx-6"
                  >
                    <TabsTrigger value="gear">Gear</TabsTrigger>
                    <TabsTrigger
                      value="breakdown"
                      disabled={
                        weaponTypes.length === 0 && !breakdown.weaponType
                      }
                    >
                      Weapon breakdown
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent
                    value="gear"
                    className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain px-4 sm:px-6"
                  >
                    {result && (
                      <>
                        <section
                          aria-labelledby="metrics-weapon-filters"
                          className="pt-4"
                        >
                          <h2
                            id="metrics-weapon-filters"
                            className="text-sm font-semibold"
                          >
                            Weapons
                          </h2>
                          {legacy && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="mt-3 gap-2"
                              onClick={() =>
                                updateWeapons({ intrinsicFrame: '' })
                              }
                            >
                              Frame · {legacy.label}
                              <X className="size-3.5" aria-hidden="true" />
                            </Button>
                          )}
                          {availableSlots.length ? (
                            availableSlots.map((slot) => (
                              <WeaponSlotFields
                                key={slot}
                                slot={slot}
                                filters={draft.filters}
                                options={result.options[slot]}
                                onChange={updateWeapons}
                              />
                            ))
                          ) : (
                            <p className="py-3 text-xs text-muted-foreground">
                              No weapon choices for the current filters.
                            </p>
                          )}
                        </section>
                        <section
                          aria-labelledby="metrics-other-gear"
                          className="space-y-3 py-4"
                        >
                          <h2
                            id="metrics-other-gear"
                            className="text-sm font-semibold"
                          >
                            Other gear
                          </h2>
                          <OtherGearFields
                            filters={draft.filters}
                            options={result.options}
                            onChange={updateOtherGear}
                          />
                        </section>
                      </>
                    )}
                  </TabsContent>
                  <TabsContent
                    value="breakdown"
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6"
                  >
                    <WeaponBreakdownFields
                      types={weaponTypes}
                      selection={draft.breakdown}
                      onChange={(breakdown) =>
                        setDraft({ ...draft, breakdown })
                      }
                    />
                  </TabsContent>
                </Tabs>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
                  <div>
                    <p
                      role="status"
                      className="text-sm font-semibold tabular-nums"
                    >
                      {result &&
                        `${result.matchCount} of ${formatGearCount(totalMatches, 'match')}`}
                      {editingBreakdown &&
                        (activeBreakdown.weaponType
                          ? formatGearCount(breakdownGames ?? 0, 'match')
                          : 'Choose a weapon type')}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 px-2 text-xs text-muted-foreground"
                      disabled={
                        editingBreakdown
                          ? !activeBreakdown.weaponType
                          : !pending
                      }
                      onClick={() =>
                        setDraft(
                          editingBreakdown
                            ? {
                                ...draft,
                                breakdown: EMPTY_METRICS_WEAPON_FRAME_SELECTION,
                              }
                            : { ...draft, filters: emptyGearFilters },
                        )
                      }
                    >
                      {editingBreakdown ? 'Reset breakdown' : 'Reset gear'}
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
        {!breakdown.weaponType && (
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {matchedCount} of {formatGearCount(totalMatches, 'match')}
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
