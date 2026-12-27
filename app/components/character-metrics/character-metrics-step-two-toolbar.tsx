import { ArrowLeft, X } from 'lucide-react';
import { useMemo } from 'react';
import { GearFilterBar } from '~/components/gear-filters';
import {
  type GearFilterChip,
  getGearChips,
} from '~/components/gear-filters/gear-filter-chips';
import { Button } from '~/components/ui/button';
import type { MetricsGearFiltersState } from '~/hooks/use-metrics-gear-filters';
import type {
  GearFilterOptions,
  GearFilterSelection,
} from '~/lib/gear-filters';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';

export interface ExtraGearFilterChipsProps {
  filters: GearFilterSelection;
  options: GearFilterOptions;
  onRemove: (next: Partial<GearFilterSelection>) => void;
}

function isExtraGearFilterChip(
  chip: GearFilterChip,
  filters: GearFilterSelection,
  options: GearFilterOptions,
): boolean {
  if (chip.key === 'exoticArmor') {
    return !options.exoticArmor.some(
      (item) => item.value === filters.exoticArmor,
    );
  }
  if (
    chip.key === 'kinetic' ||
    chip.key === 'energy' ||
    chip.key === 'power'
  ) {
    const slotOptions = options[chip.key];
    if (slotOptions.weapons.length === 0) {
      return true;
    }
    const weaponHash = filters[chip.key];
    if (
      weaponHash &&
      !slotOptions.weapons.some((item) => item.value === weaponHash)
    ) {
      return true;
    }
    const typeValue = filters[`${chip.key}Type`];
    if (
      typeValue &&
      !slotOptions.weaponTypes.some((item) => item.value === typeValue)
    ) {
      return true;
    }
    return false;
  }
  return (
    chip.key === 'intrinsicFrame' ||
    chip.key === 'traitPerk' ||
    chip.key.endsWith('Frame')
  );
}

export function ExtraGearFilterChips({
  filters,
  options,
  onRemove,
}: ExtraGearFilterChipsProps) {
  const extraChips = useMemo(
    () =>
      getGearChips(filters, options).filter((chip) =>
        isExtraGearFilterChip(chip, filters, options),
      ),
    [filters, options],
  );

  if (extraChips.length === 0) {
    return null;
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {extraChips.map(({ key, group, label, removeLabel, clear }) => (
        <Button
          key={key}
          type="button"
          size="sm"
          variant="outline"
          className="min-h-8 max-w-full gap-1.5 rounded-full border-primary/40 bg-primary/10 px-2.5 text-xs"
          aria-label={removeLabel ?? `Remove ${group} ${label}`}
          onClick={() => onRemove({ ...filters, ...clear })}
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
  );
}

export interface CharacterMetricsStepTwoToolbarProps {
  gearFilters: MetricsGearFiltersState;
  matchedCount: number;
  totalCount: number;
  lastFunnelOrigin: MetricsWeaponFrameSelection | null;
  onReturnToLaunchpad: (origin?: MetricsWeaponFrameSelection | null) => void;
}

export function CharacterMetricsStepTwoToolbar({
  gearFilters,
  matchedCount,
  totalCount,
  lastFunnelOrigin,
  onReturnToLaunchpad,
}: CharacterMetricsStepTwoToolbarProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {lastFunnelOrigin?.frame && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-9 gap-1.5"
            onClick={() => onReturnToLaunchpad(lastFunnelOrigin)}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {lastFunnelOrigin.frame} guns
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={() => onReturnToLaunchpad()}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Launchpad
        </Button>
      </div>
      <GearFilterBar
        options={gearFilters.options}
        filters={gearFilters.filters}
        onKineticChange={gearFilters.setKinetic}
        onKineticTypeChange={gearFilters.setKineticType}
        onClearKinetic={gearFilters.clearKinetic}
        onEnergyChange={gearFilters.setEnergy}
        onEnergyTypeChange={gearFilters.setEnergyType}
        onClearEnergy={gearFilters.clearEnergy}
        onPowerChange={gearFilters.setPower}
        onPowerTypeChange={gearFilters.setPowerType}
        onClearPower={gearFilters.clearPower}
        onExoticArmorChange={gearFilters.setExoticArmor}
        onTraitPerkChange={gearFilters.setTraitPerk}
        showTraitPerk={false}
        allowWeaponTypes={false}
        onClearWeaponRoll={() => gearFilters.setWeaponRoll('')}
        onClearFilters={gearFilters.clearGearFilters}
        matchedCount={matchedCount}
        totalCount={totalCount}
      />
      <ExtraGearFilterChips
        filters={gearFilters.filters}
        options={gearFilters.options}
        onRemove={gearFilters.replaceGearFilters}
      />
    </div>
  );
}
