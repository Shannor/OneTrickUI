import {
  AlertTriangleIcon,
  CheckCircle2,
  InfoIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import type {
  ArmorSetBonus,
  ArmorSetBonusSummary,
  ArmorSetComparison,
} from '~/api';
import {
  ArmorSetBonusTooltipDetails,
  formatArmorSetBonusSummary,
} from '~/components/armor-set-bonuses';
import { badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn } from '~/lib/utils';

import {
  formatArmorSetSummaryList,
  toActiveArmorSetBonuses,
} from './similar-loadouts-utils';

export interface ArmorSetBonusDiffHeadingParams {
  armorSetBonusMatch: boolean;
  candidateBonuses?: ArmorSetBonus[];
  targetBonuses?: ArmorSetBonus[];
}

export function getArmorSetBonusDiffHeading({
  armorSetBonusMatch,
  candidateBonuses = [],
  targetBonuses = [],
}: ArmorSetBonusDiffHeadingParams): string {
  const candidateSummary = formatArmorSetBonusSummary(candidateBonuses);
  const targetSummary = formatArmorSetBonusSummary(targetBonuses);

  if (candidateBonuses.length === 0 && targetBonuses.length === 0) {
    return 'Neither loadout has active Armor Set Bonuses';
  }
  if (armorSetBonusMatch) {
    return `Same Armor Set Bonuses as Primary (${candidateSummary})`;
  }
  if (candidateBonuses.length === 0) {
    return `No active Armor Set Bonuses (Primary has ${targetSummary})`;
  }
  if (targetBonuses.length === 0) {
    return 'Active Armor Set Bonuses (Primary has none)';
  }
  return `Different Armor Set Bonuses than Primary (${targetSummary})`;
}

function ArmorSetSummaryTooltipDetails({
  sets,
  heading,
}: {
  sets?: ArmorSetBonusSummary[];
  heading: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {heading}
      </span>
      {!sets || sets.length === 0 ? (
        <span className="text-sm text-muted-foreground">
          No equipped armor sets
        </span>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {sets.map((set) => (
            <li
              key={String(set.setHash)}
              className="flex flex-col gap-0.5 text-xs sm:text-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate font-medium text-foreground">
                  {set.setName}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {set.pieceCount}pc
                </span>
              </div>
              {set.activePerks && set.activePerks.length > 0 && (
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {set.activePerks.map((perk) => (
                    <span
                      key={`${String(perk.hash)}-${perk.requiredSetCount}`}
                    >
                      {perk.name} ({perk.requiredSetCount}pc)
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface ArmorSetBonusDiffBadgeProps {
  armorSetBonusMatch: boolean;
  candidateBonuses?: ArmorSetBonus[];
  targetBonuses?: ArmorSetBonus[];
  armorSets?: ArmorSetComparison;
  unavailable?: boolean;
}

export function ArmorSetBonusDiffBadge({
  armorSetBonusMatch,
  candidateBonuses = [],
  targetBonuses = [],
  armorSets,
  unavailable = false,
}: ArmorSetBonusDiffBadgeProps) {
  if (unavailable || (armorSets && !armorSets.available)) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="armor-set-bonus-diff-badge"
            data-diff-state="unavailable"
            className={cn(
              badgeVariants({ variant: 'outline' }),
              'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-amber-500/50 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-800 transition-colors hover:border-amber-500/80 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-amber-300 sm:min-h-0 sm:py-0.5',
            )}
          >
            <AlertTriangleIcon
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3"
            />
            <span className="underline decoration-dotted underline-offset-[3px]">
              Set Bonuses Unavailable
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
          Armor set bonus and piece-count data is unavailable for at least one
          snapshot (legacy data missing armor slots or set hashes).
        </TooltipContent>
      </Tooltip>
    );
  }

  if (armorSets && armorSets.bonusMatch && !armorSets.pieceMatch) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="armor-set-bonus-diff-badge"
            data-diff-state="piece-diff"
            className={cn(
              badgeVariants({ variant: 'outline' }),
              'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-sky-500/50 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-700 transition-colors hover:border-sky-500/80 hover:bg-sky-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-sky-400 sm:min-h-0 sm:py-0.5',
            )}
          >
            <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            <span className="underline decoration-dotted underline-offset-[3px]">
              Set Pieces Differ:{' '}
              {formatArmorSetSummaryList(armorSets.candidateSets)}
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-3 p-3 sm:w-auto sm:max-w-sm">
          <div className="border-b border-border/60 pb-1.5 text-xs font-semibold sm:text-sm">
            Same active set bonus, different equipped armor-set piece counts
          </div>
          <div className="grid grid-cols-1 gap-3">
            <ArmorSetSummaryTooltipDetails
              sets={armorSets.candidateSets}
              heading="This Loadout's Armor Sets"
            />
            <div className="border-t border-border/50 pt-2">
              <ArmorSetSummaryTooltipDetails
                sets={armorSets.targetSets}
                heading="Primary Target's Armor Sets"
              />
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    );
  }

  const resolvedMatch = armorSets ? armorSets.bonusMatch : armorSetBonusMatch;
  const resolvedCandidateBonuses = armorSets
    ? toActiveArmorSetBonuses(armorSets.candidateSets)
    : candidateBonuses;
  const resolvedTargetBonuses = armorSets
    ? toActiveArmorSetBonuses(armorSets.targetSets)
    : targetBonuses;
  const bothLackSetBonuses =
    resolvedCandidateBonuses.length === 0 && resolvedTargetBonuses.length === 0;
  const candidateSummary = armorSets
    ? formatArmorSetSummaryList(armorSets.candidateSets)
    : formatArmorSetBonusSummary(candidateBonuses);
  const tooltipHeading = getArmorSetBonusDiffHeading({
    armorSetBonusMatch: resolvedMatch,
    candidateBonuses: resolvedCandidateBonuses,
    targetBonuses: resolvedTargetBonuses,
  });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-testid="armor-set-bonus-diff-badge"
          data-diff-state={resolvedMatch ? 'match' : 'differ'}
          className={cn(
            badgeVariants({
              variant: resolvedMatch ? 'secondary' : 'outline',
            }),
            'group min-h-7 cursor-pointer touch-manipulation px-2.5 py-1 text-xs transition-colors sm:min-h-0 sm:py-0.5',
            resolvedMatch
              ? 'gap-1.5 border border-transparent font-medium hover:border-border hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:gap-1'
              : 'gap-1.5 border-sky-500/50 bg-sky-500/10 text-sky-700 hover:border-sky-500/80 hover:bg-sky-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-sky-400',
          )}
        >
          {resolvedMatch ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">
                {bothLackSetBonuses ? 'No Set Bonuses' : 'Set Bonus Match'}
              </span>
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
              />
            </>
          ) : (
            <>
              <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted underline-offset-[3px]">
                Set: {candidateSummary}
              </span>
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
              />
            </>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-3 p-3 sm:w-auto sm:max-w-sm">
        <div className="border-b border-border/60 pb-1.5 text-xs font-semibold sm:text-sm">
          {tooltipHeading}
        </div>
        <div className="grid grid-cols-1 gap-3">
          {armorSets ? (
            <>
              <ArmorSetSummaryTooltipDetails
                sets={armorSets.candidateSets}
                heading="This Loadout's Armor Sets"
              />
              {!resolvedMatch && (
                <div className="border-t border-border/50 pt-2">
                  <ArmorSetSummaryTooltipDetails
                    sets={armorSets.targetSets}
                    heading="Primary Target's Armor Sets"
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <ArmorSetBonusTooltipDetails
                bonuses={candidateBonuses}
                heading="This Loadout's Set Bonuses"
              />
              {!resolvedMatch && (
                <div className="border-t border-border/50 pt-2">
                  <ArmorSetBonusTooltipDetails
                    bonuses={targetBonuses}
                    heading="Primary Target's Set Bonuses"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
