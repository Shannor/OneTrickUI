import { SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet';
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
  getGearFrameFilters,
  parseGearFilters,
  writeGearFilters,
} from '~/lib/gear-filters';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

export interface GearFilterDrawerProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  countUnit?: GearCountUnit;
  totalCount?: number;
  matchedCount?: number;
  showLegacyFramePicker?: boolean;
  preview?: (filters: GearFilterSelection) => {
    matchCount: number;
    options: GearFilterOptions;
  };
  apply: (filters: GearFilterSelection) => void;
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
  const hasWeaponChoices =
    options.weapons.length > 0 || options.weaponTypes.length > 0;
  const frames = options.frames ?? [];
  const selectedWeapon = options.weapons.find(
    ({ value }) => value === filters[slot],
  );

  return (
    <section
      aria-label={`${label} weapon filters`}
      className="min-w-0 border-b border-border/70 py-3 last:border-0"
    >
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold">{label}</h3>
        <div className="grid grid-cols-2 items-start gap-3">
          {hasWeaponChoices && (
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-muted-foreground">Weapon or type</p>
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
                  onChange({ [slot]: hash, [typeKey]: '' })
                }
                onWeaponTypeChange={(type) =>
                  onChange({ [slot]: '', [typeKey]: type })
                }
                onClearSlot={() => onChange({ [slot]: '', [typeKey]: '' })}
              />
            </div>
          )}
          {frames.length > 0 && (
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-muted-foreground">Frame</p>
              <GearFacetPicker
                label={`${label} frame`}
                allLabel="Any frame"
                searchPlaceholder={`Search ${slot} frames...`}
                value={filters[frameKey] ?? ''}
                items={frames}
                countUnit={countUnit}
                asField
                onValueChange={(hash) => onChange({ [frameKey]: hash })}
              />
            </div>
          )}
          {frames.length === 0 &&
            selectedWeapon?.tierType === EXOTIC_TIER_TYPE && (
              <div className="min-w-0 space-y-1">
                <p className="text-xs text-muted-foreground">Frame</p>
                <p className="text-xs text-muted-foreground">
                  Exotic weapons use their own intrinsic perks.
                </p>
              </div>
            )}
        </div>
      </div>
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
    key: keyof GearFilterSelection;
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

    if (filters[slot] || filters[typeKey]) {
      chips.push({
        key: slot,
        group,
        label: weapon?.label ?? (filters[typeKey] || `Weapon ${filters[slot]}`),
        clear: applyWeaponFilterChanges(filters, { [slot]: '', [typeKey]: '' }),
      });
    }
    if (filters[frameKey]) {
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

  if (filters.intrinsicFrame)
    chips.push({
      key: 'intrinsicFrame',
      group: 'Frame',
      label: legacy?.label ?? `Frame ${filters.intrinsicFrame}`,
      clear: { intrinsicFrame: '' },
    });
  if (filters.exoticArmor)
    chips.push({
      key: 'exoticArmor',
      group: 'Armor',
      label: exotic?.label ?? `Exotic ${filters.exoticArmor}`,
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

export function GearFilterDrawer({
  filters,
  options,
  countUnit = 'match',
  totalCount,
  matchedCount,
  showLegacyFramePicker = false,
  preview,
  apply,
}: GearFilterDrawerProps) {
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState<GearFilterSelection | null>(null);
  const result = useMemo(() => draft && preview?.(draft), [draft, preview]);
  const draftOptions = result?.options ?? options;
  const weaponsHeadingId = useId();
  const otherGearHeadingId = useId();
  const pending = draft ? serializeGearFilters(draft) : '';
  const dirty = pending !== serializeGearFilters(filters);
  const chips = getGearChips(filters, options);
  const activeCount = chips.length;
  const legacy =
    draft &&
    options.intrinsicFrames?.find(
      ({ value }) => value === draft.intrinsicFrame,
    );

  const availableSlots = GEAR_WEAPON_SLOTS.filter((slot) => {
    const { weapons, weaponTypes, frames } = draftOptions[slot];
    return weapons.length || weaponTypes.length || frames?.length;
  });

  function updateWeapons(changes: WeaponFilterChanges) {
    setDraft(
      (previous) => previous && applyWeaponFilterChanges(previous, changes),
    );
  }

  function updateOtherGear(changes: Partial<GearFilterSelection>) {
    setDraft((previous) => previous && { ...previous, ...changes });
  }

  function applyDraft() {
    if (!draft || !dirty) return;
    apply(draft);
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
          onOpenChange={(open) => setDraft(open ? filters : null)}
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
                <div className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain px-4 sm:px-6">
                  <section aria-labelledby={weaponsHeadingId} className="pt-4">
                    <h2 id={weaponsHeadingId} className="text-sm font-semibold">
                      Weapons
                    </h2>
                    <LegacyFrameFilterControl
                      showLegacyFramePicker={showLegacyFramePicker}
                      draft={draft}
                      intrinsicFrames={draftOptions.intrinsicFrames}
                      legacyLabel={legacy?.label}
                      countUnit={countUnit}
                      onChange={(intrinsicFrame) =>
                        updateWeapons({ intrinsicFrame })
                      }
                    />
                    {availableSlots.length ? (
                      availableSlots.map((slot) => (
                        <WeaponSlotFields
                          key={slot}
                          slot={slot}
                          filters={draft}
                          options={draftOptions[slot]}
                          countUnit={countUnit}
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
                    aria-labelledby={otherGearHeadingId}
                    className="space-y-3 py-4"
                  >
                    <h2
                      id={otherGearHeadingId}
                      className="text-sm font-semibold"
                    >
                      Other gear
                    </h2>
                    <OtherGearFields
                      filters={draft}
                      options={draftOptions}
                      countUnit={countUnit}
                      onChange={updateOtherGear}
                    />
                  </section>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
                  <div>
                    {result && totalCount !== undefined && (
                      <p
                        role="status"
                        className="text-sm font-semibold tabular-nums"
                      >
                        {result.matchCount} of{' '}
                        {formatGearCount(totalCount, countUnit)}
                      </p>
                    )}
                    {!preview && dirty && (
                      <p className="text-xs text-muted-foreground">
                        Option counts reflect applied filters.
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 px-2 text-xs text-muted-foreground"
                      disabled={!pending}
                      onClick={() => setDraft(emptyGearFilters)}
                    >
                      Reset gear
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
        {matchedCount !== undefined && totalCount !== undefined && (
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {matchedCount} of {formatGearCount(totalCount, countUnit)}
          </span>
        )}
      </div>
      {chips.length > 0 && (
        <div className="flex min-w-0 flex-wrap gap-2">
          {chips.map(({ key, group, label, removeLabel, clear }) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant="outline"
              className="min-h-9 max-w-full gap-1.5 rounded-full border-primary/40 bg-primary/10 px-2.5 text-xs"
              aria-label={removeLabel ?? `Remove ${group} ${label}`}
              onClick={() => apply({ ...filters, ...clear })}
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

function LegacyFrameFilterControl({
  showLegacyFramePicker,
  draft,
  intrinsicFrames,
  legacyLabel,
  countUnit,
  onChange,
}: {
  showLegacyFramePicker: boolean;
  draft: GearFilterSelection;
  intrinsicFrames: GearFilterOptions['intrinsicFrames'];
  legacyLabel?: string;
  countUnit: GearCountUnit;
  onChange: (intrinsicFrame: string) => void;
}) {
  const showPicker =
    showLegacyFramePicker &&
    !getGearFrameFilters(draft).some(({ slot }) => slot) &&
    Boolean(intrinsicFrames?.length);
  if (showPicker) {
    return (
      <div className="mt-3">
        <GearFacetPicker
          label="Weapon frame"
          allLabel="Any frame"
          searchPlaceholder="Search weapon frames..."
          value={draft.intrinsicFrame}
          items={intrinsicFrames ?? []}
          countUnit={countUnit}
          asField
          onValueChange={onChange}
        />
      </div>
    );
  }
  if (draft.intrinsicFrame) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 gap-2"
        onClick={() => onChange('')}
      >
        Frame · {legacyLabel ?? draft.intrinsicFrame}
        <X className="size-3.5" aria-hidden="true" />
      </Button>
    );
  }
  return null;
}
