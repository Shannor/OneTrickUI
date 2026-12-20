import { SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet';
import type { WeaponFilterPreview } from '~/hooks/use-metrics-gear-filters';
import { useIsMobile } from '~/hooks/use-mobile';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearSlotOptions,
  type GearWeaponSlot,
  WEAPON_FILTER_KEYS,
  type WeaponFilterChanges,
  formatGearCount,
} from '~/lib/gear-filters';
import { EXOTIC_TIER_TYPE } from '~/lib/weapon-rarity';

import { GearFacetPicker } from './gear-facet-picker';
import { SlotWeaponFilterPicker } from './slot-weapon-filter-picker';

interface WeaponFilterDrawerProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  totalMatches: number;
  preview: (changes: WeaponFilterChanges) => WeaponFilterPreview;
  apply: (changes: WeaponFilterChanges) => void;
}

const clearedWeapons: WeaponFilterChanges = Object.fromEntries(
  WEAPON_FILTER_KEYS.map((key) => [key, '']),
);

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
      className="min-w-0 border-b border-border/70 py-4 last:border-0"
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

export function WeaponFilterDrawer({
  filters,
  options,
  totalMatches,
  preview,
  apply,
}: WeaponFilterDrawerProps) {
  const isMobile = useIsMobile();
  const [draft, setDraft] = useState<WeaponFilterChanges | null>(null);
  const result = useMemo(() => draft && preview(draft), [draft, preview]);

  const applied = GEAR_WEAPON_SLOTS.flatMap((slot) => {
    const label = GEAR_WEAPON_SLOT_LABELS[slot];
    const typeKey = `${slot}Type` as const;
    const frameKey = `${slot}Frame` as const;
    const weapon = options[slot].weapons.find(
      ({ value }) => value === filters[slot],
    );
    const frame = options[slot].frames?.find(
      ({ value }) => value === filters[frameKey],
    );
    const chips: {
      key: string;
      slot: string;
      label: string;
      clear: WeaponFilterChanges;
    }[] = [];
    if (weapon || filters[typeKey]) {
      chips.push({
        key: slot,
        slot: label,
        label: weapon?.label ?? filters[typeKey],
        clear: { [slot]: '', [typeKey]: '' },
      });
    }
    if (frame) {
      chips.push({
        key: frameKey,
        slot: label,
        label: frame.label,
        clear: { [frameKey]: '' },
      });
    }
    return chips;
  });
  const legacy = options.intrinsicFrames?.find(
    ({ value }) => value === filters.intrinsicFrame,
  );
  if (legacy) {
    applied.push({
      key: 'intrinsicFrame',
      slot: 'Frame',
      label: legacy.label,
      clear: { intrinsicFrame: '' },
    });
  }

  const dirty =
    result &&
    WEAPON_FILTER_KEYS.some(
      (key) => (filters[key] ?? '') !== (result.filters[key] ?? ''),
    );
  const hasDraftFilters =
    result && WEAPON_FILTER_KEYS.some((key) => result.filters[key]);
  const availableSlots = result
    ? GEAR_WEAPON_SLOTS.filter((slot) => {
        const { weapons, weaponTypes, frames } = result.options[slot];
        return (
          weapons.length > 0 ||
          weaponTypes.length > 0 ||
          Boolean(frames?.length)
        );
      })
    : [];

  function updateDraft(changes: WeaponFilterChanges) {
    setDraft((previous) => previous && { ...previous, ...changes });
  }

  function applyDraft() {
    if (!draft || !dirty) return;
    apply(draft);
    setDraft(null);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Sheet
        open={draft !== null}
        onOpenChange={(open) => setDraft(open ? {} : null)}
      >
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-2 sm:min-h-9"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Weapons
            {applied.length > 0 && (
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs tabular-nums text-primary">
                {applied.length}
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
        >
          <SheetHeader className="shrink-0 space-y-1 border-b border-border/70 px-4 pb-3 pr-12 pt-4 text-left sm:px-6 sm:py-5 sm:pr-12">
            <SheetTitle>Weapon filters</SheetTitle>
            <SheetDescription>Each selected slot must match.</SheetDescription>
          </SheetHeader>
          {result && (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6">
                {result.filters.intrinsicFrame && legacy && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-4 gap-2"
                    onClick={() => updateDraft({ intrinsicFrame: '' })}
                    aria-label={`Remove frame ${legacy.label}`}
                  >
                    Frame · {legacy.label}
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
                {availableSlots.length === 0 && (
                  <p className="py-4 text-sm text-muted-foreground">
                    No weapon choices for the current filters.
                  </p>
                )}
                {availableSlots.map((slot) => (
                  <WeaponSlotFields
                    key={slot}
                    slot={slot}
                    filters={result.filters}
                    options={result.options[slot]}
                    onChange={updateDraft}
                  />
                ))}
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3 sm:px-6">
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
                    disabled={!hasDraftFilters}
                    onClick={() => setDraft(clearedWeapons)}
                  >
                    Reset weapons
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
      {applied.map(({ key, slot, label, clear }) => (
        <Button
          key={key}
          type="button"
          size="sm"
          variant="outline"
          className="min-h-9 max-w-full gap-1.5 rounded-full border-primary/40 bg-primary/10 px-2.5 text-xs"
          aria-label={`Remove ${slot} ${label}`}
          onClick={() => apply(clear)}
        >
          <span className="font-semibold text-primary">{slot}</span>
          <span className="truncate">{label}</span>
          <X
            className="size-3 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      ))}
    </div>
  );
}
