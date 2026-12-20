import { SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import {
  GAME_MODE_OPTIONS,
  GameModeSelector,
} from '~/components/game-mode-selector';
import { Button } from '~/components/ui/button';
import {
  DateRangeLabel,
  DateRangePicker,
} from '~/components/ui/date-range-picker';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet';
import type { GearFilterPreview } from '~/hooks/use-metrics-gear-filters';
import { useIsMobile } from '~/hooks/use-mobile';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  type WeaponFilterChanges,
  applyWeaponFilterChanges,
  formatGearCount,
} from '~/lib/gear-filters';
import {
  type CharacterMetricsMatchFilters,
  DEFAULT_CHARACTER_METRICS_MATCH_FILTERS,
  DEFAULT_METRICS_MODE,
  DEFAULT_METRICS_TIME,
  writeCharacterMetricsMatchFilters,
} from '~/lib/metrics-url-filters';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

interface CharacterMetricsFilterDrawerProps {
  filters: CharacterMetricsMatchFilters;
  options: GearFilterOptions;
  totalMatches: number;
  matchedCount: number;
  preview: (filters: CharacterMetricsMatchFilters) => GearFilterPreview;
  apply: (filters: CharacterMetricsMatchFilters) => void;
}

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
                countUnit="match"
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
                countUnit="match"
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

    if (weapon || filters[typeKey]) {
      chips.push({
        key: slot,
        group,
        label: weapon?.label ?? filters[typeKey],
        clear: applyWeaponFilterChanges(filters, { [slot]: '', [typeKey]: '' }),
      });
    }
    if (frame) {
      chips.push({
        key: frameKey,
        group,
        label: frame.label,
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

  if (legacy)
    chips.push({
      key: 'intrinsicFrame',
      group: 'Frame',
      label: legacy.label,
      clear: { intrinsicFrame: '' },
    });
  if (exotic)
    chips.push({
      key: 'exoticArmor',
      group: 'Armor',
      label: exotic.label,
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

function filterParams(filters: CharacterMetricsMatchFilters) {
  const params = new URLSearchParams();
  writeCharacterMetricsMatchFilters(params, filters);
  return params;
}

export function CharacterMetricsFilterDrawer({
  filters,
  options,
  totalMatches,
  matchedCount,
  preview,
  apply,
}: CharacterMetricsFilterDrawerProps) {
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState<CharacterMetricsMatchFilters | null>(null);
  const result = useMemo(() => draft && preview(draft), [draft, preview]);
  const current = filterParams(filters);
  const pending = draft ? filterParams(draft).toString() : '';
  const dirty = pending !== current.toString();
  const chips = getGearChips(filters.gearFilters, options);
  const activeCount =
    chips.length +
    Number(filters.time !== DEFAULT_METRICS_TIME) +
    Number(filters.gameMode !== DEFAULT_METRICS_MODE);
  const modeLabel = GAME_MODE_OPTIONS.find(
    ({ value }) => value === filters.gameMode,
  )?.mobileLabel;
  const legacy =
    draft &&
    options.intrinsicFrames?.find(
      ({ value }) => value === draft.gearFilters.intrinsicFrame,
    );

  const availableSlots = result
    ? GEAR_WEAPON_SLOTS.filter((slot) => {
        const { weapons, weaponTypes, frames } = result.options[slot];
        return weapons.length || weaponTypes.length || frames?.length;
      })
    : [];

  function updateDraft(changes: Partial<CharacterMetricsMatchFilters>) {
    setDraft((previous) => previous && { ...previous, ...changes });
  }

  function updateWeapons(changes: WeaponFilterChanges) {
    setDraft(
      (previous) =>
        previous && {
          ...previous,
          gearFilters: applyWeaponFilterChanges(previous.gearFilters, changes),
        },
    );
  }

  function updateOtherGear(changes: Partial<GearFilterSelection>) {
    setDraft(
      (previous) =>
        previous && {
          ...previous,
          gearFilters: { ...previous.gearFilters, ...changes },
        },
    );
  }

  function applyDraft() {
    if (!draft || !dirty) return;
    apply(draft);
    setDraft(null);
  }

  return (
    <div
      role="group"
      aria-label="Match filters"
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
                activeCount ? `Filters, ${activeCount} active` : 'Filters'
              }
              className="min-h-11 gap-2 sm:min-h-9"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Filters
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
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            {draft && result && (
              <>
                <div className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain px-4 sm:px-6">
                  <section
                    aria-labelledby="metrics-time-mode"
                    className="space-y-3 py-4"
                  >
                    <h2
                      id="metrics-time-mode"
                      className="text-sm font-semibold"
                    >
                      Time &amp; mode
                    </h2>
                    <FilterField label="Date range">
                      <DateRangePicker
                        value={draft.time}
                        onValueChange={(time) => updateDraft({ time })}
                      />
                    </FilterField>
                    <GameModeSelector
                      value={draft.gameMode}
                      onValueChange={(gameMode) => updateDraft({ gameMode })}
                      layout="buttons"
                    />
                  </section>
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
                        onClick={() => updateWeapons({ intrinsicFrame: '' })}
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
                          filters={draft.gearFilters}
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
                      filters={draft.gearFilters}
                      options={result.options}
                      onChange={updateOtherGear}
                    />
                  </section>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
                  <div>
                    <p
                      role="status"
                      className="text-sm font-semibold tabular-nums"
                    >
                      {result.matchCount} of{' '}
                      {formatGearCount(totalMatches, 'match')}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ml-2 px-2 text-xs text-muted-foreground"
                      disabled={!pending}
                      onClick={() =>
                        setDraft(DEFAULT_CHARACTER_METRICS_MATCH_FILTERS)
                      }
                    >
                      Reset filters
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>
            <DateRangeLabel value={filters.time} /> · {modeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium tabular-nums text-foreground">
            {matchedCount} of {formatGearCount(totalMatches, 'match')}
          </span>
        </div>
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
              onClick={() =>
                apply({
                  ...filters,
                  gearFilters: { ...filters.gearFilters, ...clear },
                })
              }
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
