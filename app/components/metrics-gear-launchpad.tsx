import { Filter, Zap } from 'lucide-react';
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
import { setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

const emptyGearFilters = parseGearFilters(new URLSearchParams());
const MAX_QUICK_WEAPONS = 3;

interface QuickFilterShortcut {
  key: string;
  group: string;
  label: string;
  count: number;
  icon?: string;
  tierType?: number;
  filters: Partial<GearFilterSelection>;
}

function deriveQuickFilters(
  options: GearFilterOptions,
): QuickFilterShortcut[] {
  const shortcuts: QuickFilterShortcut[] = [];
  const topExotic = options.exoticArmor[0];
  if (topExotic) {
    shortcuts.push({
      key: `exotic:${topExotic.value}`,
      group: 'Armor',
      label: topExotic.label,
      count: topExotic.count,
      icon: topExotic.icon,
      tierType: topExotic.tierType,
      filters: { exoticArmor: topExotic.value },
    });
  }

  const toShortcut = (slot: GearWeaponSlot) =>
    options[slot].weapons.map((weapon) => ({
      key: `${slot}:${weapon.value}`,
      group: GEAR_WEAPON_SLOT_LABELS[slot],
      label: weapon.label,
      count: weapon.count,
      icon: weapon.icon,
      tierType: weapon.tierType,
      filters: { [slot]: weapon.value },
    }));

  const byCountAndName = (a: QuickFilterShortcut, b: QuickFilterShortcut) =>
    b.count - a.count || a.label.localeCompare(b.label);

  const primaryWeapons = [
    ...toShortcut('kinetic'),
    ...toShortcut('energy'),
  ].sort(byCountAndName);

  const weaponShortcuts = primaryWeapons.slice(0, MAX_QUICK_WEAPONS);
  if (weaponShortcuts.length < MAX_QUICK_WEAPONS) {
    const powerWeapons = toShortcut('power').sort(byCountAndName);
    weaponShortcuts.push(
      ...powerWeapons.slice(0, MAX_QUICK_WEAPONS - weaponShortcuts.length),
    );
  }

  return [...shortcuts, ...weaponShortcuts];
}

export interface MetricsGearLaunchpadProps {
  options: GearFilterOptions;
  totalScopedMatches: number;
  preview: (filters: GearFilterSelection) => GearFilterPreview;
  onApplyFilters: (filters: GearFilterSelection) => void;
  onViewAllMatches: () => void;
}

function pruneDraftToOptions(
  draft: GearFilterSelection,
  options: GearFilterOptions,
): GearFilterSelection {
  const next = { ...draft };
  for (const slot of GEAR_WEAPON_SLOTS) {
    const weapon = next[slot];
    if (weapon && !options[slot].weapons.some((item) => item.value === weapon)) {
      next[slot] = '';
    }
    const weaponType = next[`${slot}Type`];
    if (
      weaponType &&
      !options[slot].weaponTypes.some((item) => item.value === weaponType)
    ) {
      next[`${slot}Type`] = '';
    }
  }
  if (
    next.exoticArmor &&
    !options.exoticArmor.some((item) => item.value === next.exoticArmor)
  ) {
    next.exoticArmor = '';
  }
  return next;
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
          <Filter className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="font-sans text-xs font-bold uppercase tracking-wider text-primary">
            Filter by known gear
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Tap a quick filter to jump straight into Metrics, or combine
          searchable filters below.
        </p>
      </div>

      {quickFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Zap className="size-3.5 text-primary" aria-hidden="true" />
            Quick filters
          </span>
          {quickFilters.map((shortcut) => (
            <Button
              key={shortcut.key}
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 max-w-full gap-1.5 rounded-full px-3 text-xs"
              onClick={() =>
                onApplyFilters({ ...emptyGearFilters, ...shortcut.filters })
              }
            >
              {shortcut.icon && (
                <img
                  src={setBungieUrl(shortcut.icon)}
                  alt=""
                  className="size-4 shrink-0 rounded-sm"
                  loading="lazy"
                />
              )}
              <span className="font-semibold uppercase tracking-wide text-muted-foreground">
                {shortcut.group}
              </span>
              <span
                className={`truncate font-medium ${getWeaponRarityClass({ tierType: shortcut.tierType }) ?? ''}`}
              >
                {shortcut.label}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {shortcut.count}
              </span>
            </Button>
          ))}
        </div>
      )}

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
