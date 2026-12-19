import { CrosshairIcon, Gamepad2Icon, TrophyIcon } from 'lucide-react';
import type { CharacterSnapshot, ItemSnapshot } from '~/api';
import type { CombinedStatsResult } from '~/calculations/precision';
import {
  ArmorSetBonusPill,
  NoArmorSetBonusPill,
} from '~/components/armor-set-bonuses';
import { GearItemPill } from '~/components/gear-item-pill';
import { SubClassHeader } from '~/components/sub-class/header';
import { Badge } from '~/components/ui/badge';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';
import { SubClassProvider } from '~/providers/sub-class-provider';

export interface SimilarLoadoutsPrimaryHeaderProps {
  target: CharacterSnapshot;
  individualStats: CombinedStatsResult;
  combinedStats: CombinedStatsResult;
  exoticArmor?: ItemSnapshot;
  classStats: { stat: string; value: number }[];
}

export function SimilarLoadoutsPrimaryHeader({
  target,
  individualStats,
  combinedStats,
  exoticArmor,
  classStats,
}: SimilarLoadoutsPrimaryHeaderProps) {
  const armorSetBonuses = target.armorSetBonuses ?? [];

  return (
    <div
      data-testid="primary-loadout-header"
      className="flex flex-col gap-3.5 rounded-lg border border-primary/40 bg-primary/5 p-4"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
            <Badge
              variant="default"
              className="w-fit shrink-0 whitespace-nowrap"
            >
              Primary Target
            </Badge>
            <h3 className="w-full break-words text-lg font-bold tracking-tight text-foreground sm:w-auto sm:text-xl lg:text-2xl">
              {target.name || 'Loadout'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground sm:text-sm">
            <span>{individualStats.matches} Matches</span>
            <span>{individualStats.winPercentage}% Win Rate</span>
            <span>{individualStats.kd.toFixed(2)} K/D</span>
          </div>
        </div>

        {target.loadout?.[SUBCLASS_BUCKET] && (
          <SubClassProvider snapshot={target}>
            <SubClassHeader />
          </SubClassProvider>
        )}
      </div>

      <div
        data-testid="primary-gear-grid"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
      >
        <GearItemPill
          label="Kinetic"
          item={target.loadout?.[KINETIC_BUCKET]}
          tooltipHeading="Primary Kinetic"
        />
        <GearItemPill
          label="Energy"
          item={target.loadout?.[ENERGY_BUCKET]}
          tooltipHeading="Primary Energy"
        />
        <GearItemPill
          label="Power Weapon"
          item={target.loadout?.[POWER_BUCKET]}
          tooltipHeading="Primary Power Weapon"
        />
        <GearItemPill
          label="Exotic Armor"
          item={exoticArmor}
          highlight={!!exoticArmor}
          tooltipHeading="Primary Exotic Armor"
        />
      </div>

      <div
        data-testid="primary-armor-set-bonuses"
        className="flex flex-wrap items-center gap-2"
      >
        {armorSetBonuses.length > 0 ? (
          armorSetBonuses.map((bonus) => (
            <ArmorSetBonusPill
              key={String(bonus.setHash)}
              bonus={bonus}
              size="sm"
            />
          ))
        ) : (
          <NoArmorSetBonusPill size="sm" />
        )}
      </div>

      {classStats.length > 0 && (
        <dl
          data-testid="primary-class-stats"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-primary/15 pt-3 text-xs sm:text-sm"
        >
          {classStats.map((st) => (
            <div key={st.stat} className="inline-flex items-baseline gap-1.5">
              <dt className="font-medium text-muted-foreground">{st.stat}</dt>
              <dd className="font-semibold tabular-nums text-foreground">
                {st.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div
        data-testid="combined-stats-preview"
        className="mt-0.5 flex flex-col gap-2 border-t border-primary/20 pt-3.5"
      >
        <h4 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
          Combined
        </h4>
        <div className="grid grid-cols-3 gap-3 sm:gap-6">
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
              <Gamepad2Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
              Matches
            </span>
            <span
              data-testid="combined-matches-value"
              className="text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl"
            >
              {combinedStats.matches}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
              <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
              Win Rate
            </span>
            <span
              data-testid="combined-winrate-value"
              className="text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl"
            >
              {combinedStats.winPercentage}%
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
              <CrosshairIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
              K/D
            </span>
            <span
              data-testid="combined-kd-value"
              className="text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl"
            >
              {combinedStats.kd.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
