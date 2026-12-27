import { Filter } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  GearFacetPicker,
  SlotWeaponFilterPicker,
} from '~/components/gear-filters';
import { serializeGearFilters } from '~/components/gear-filters/gear-filter-chips';
import { FilterField } from '~/components/gear-filters/weapon-breakdown-fields';
import { Button } from '~/components/ui/button';
import type { GearFilterPreview } from '~/hooks/use-metrics-gear-filters';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  type GearFilterOptions,
  type GearFilterSelection,
  type GearWeaponSlot,
  type WeaponFilterChanges,
  applyWeaponFilterChanges,
  formatGearCount,
  hasActiveGearFilter,
  parseGearFilters,
} from '~/lib/gear-filters';

import { deriveQuickFilters, pruneDraftToOptions } from './launchpad-helpers';
import { QuickFilterStrip } from './quick-filter-strip';

const emptyGearFilters = parseGearFilters(new URLSearchParams());

export interface MetricsGearLaunchpadProps {
  options: GearFilterOptions;
  totalScopedMatches: number;
  preview: (filters: GearFilterSelection) => GearFilterPreview;
  onApplyFilters: (filters: GearFilterSelection) => void;
  onViewAllMatches: () => void;
}

export function MetricsGearLaunchpad({
  options,
  totalScopedMatches,
  preview,
  onApplyFilters,
  onViewAllMatches,
}: MetricsGearLaunchpadProps) {
  const [rawDraft, setDraft] = useState<GearFilterSelection>(emptyGearFilters);
  const draft = useMemo(
    () => pruneDraftToOptions(rawDraft, options),
    [options, rawDraft],
  );

  const hasDraft = hasActiveGearFilter(draft);
  const previewResult = useMemo(
    () => (hasDraft ? preview(draft) : undefined),
    [draft, hasDraft, preview],
  );
  const activeOptions = previewResult?.options ?? options;
  const quickFilters = useMemo(() => deriveQuickFilters(options), [options]);

  function updateWeapons(changes: WeaponFilterChanges) {
    setDraft((previous) => applyWeaponFilterChanges(previous, changes));
  }

  function updateOtherGear(changes: Partial<GearFilterSelection>) {
    setDraft((previous) => ({ ...previous, ...changes }));
  }

  const availableSlots = GEAR_WEAPON_SLOTS.filter((slot) => {
    const slotOpts = activeOptions[slot];
    return (
      slotOpts.weapons.length > 0 ||
      slotOpts.weaponTypes.length > 0 ||
      Boolean(draft[slot] || draft[`${slot}Type`])
    );
  });

  const canApply = serializeGearFilters(draft).length > 0;
  const applyLabel =
    hasDraft && previewResult
      ? `Apply (${formatGearCount(previewResult.matchCount, 'match')})`
      : 'Apply gear filter';

  return (
    <section
      aria-label="Filter by known gear"
      className="flex flex-col gap-4 overflow-hidden rounded-xl border border-border border-t-2 border-t-primary/70 bg-card p-4 font-sans sm:p-5"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5">
          <Filter
            className="h-3.5 w-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <h2 className="font-sans text-xs font-bold uppercase tracking-wider text-primary">
            Filter by known gear
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Tap a quick filter to jump straight into Metrics, or combine
          searchable filters below.
        </p>
      </div>

      <QuickFilterStrip
        shortcuts={quickFilters}
        onSelect={(shortcut) =>
          onApplyFilters({ ...emptyGearFilters, ...shortcut.filters })
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {availableSlots.map((slot: GearWeaponSlot) => {
          const slotLabel = GEAR_WEAPON_SLOT_LABELS[slot];
          const typeKey = `${slot}Type` as const;
          const frameKey = `${slot}Frame` as const;
          return (
            <FilterField key={slot} label={`${slotLabel} slot`}>
              <SlotWeaponFilterPicker
                slotLabel={slotLabel}
                allLabel="Any weapon"
                searchPlaceholder={`Search ${slot} weapons...`}
                weaponValue={draft[slot]}
                weaponTypeValue={draft[typeKey]}
                slotOptions={activeOptions[slot]}
                countUnit="match"
                asField
                allowWeaponTypes={false}
                onWeaponChange={(hash) =>
                  updateWeapons({ [slot]: hash, [typeKey]: '', [frameKey]: '' })
                }
                onWeaponTypeChange={(type) =>
                  updateWeapons({
                    [slot]: '',
                    [typeKey]: type,
                    ...(type !== draft[typeKey] ? { [frameKey]: '' } : {}),
                  })
                }
                onClearSlot={() =>
                  updateWeapons({ [slot]: '', [typeKey]: '', [frameKey]: '' })
                }
              />
            </FilterField>
          );
        })}

        {activeOptions.exoticArmor.length > 0 && (
          <FilterField label="Exotic armor">
            <GearFacetPicker
              label="Armor"
              allLabel="Any exotic"
              searchPlaceholder="Search exotic armor..."
              value={draft.exoticArmor}
              items={activeOptions.exoticArmor}
              countUnit="match"
              asField
              onValueChange={(exoticArmor) => updateOtherGear({ exoticArmor })}
            />
          </FilterField>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {hasDraft
            ? 'Clear selections or apply to view scoped telemetry.'
            : 'Or skip gear filtering to view your character-wide baseline:'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {hasDraft && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-10 text-xs text-muted-foreground sm:min-h-9"
              onClick={() => setDraft(emptyGearFilters)}
            >
              Reset
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 flex-1 sm:min-h-9 sm:flex-none"
            onClick={onViewAllMatches}
          >
            View all {formatGearCount(totalScopedMatches, 'match')}
          </Button>
          <Button
            type="button"
            size="sm"
            className="min-h-10 flex-1 sm:min-h-9 sm:flex-none"
            disabled={!canApply}
            onClick={() => onApplyFilters(draft)}
          >
            {applyLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
