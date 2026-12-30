import {
  AlertTriangleIcon,
  CheckCircle2,
  InfoIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import type { ArmorModComparison } from '~/api';
import { badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn } from '~/lib/utils';

import {
  ARMOR_MOD_SLOTS,
  formatComparisonPerkNames,
} from './similar-loadouts-utils';

export interface ArmorModDiffBadgeProps {
  armorMods?: ArmorModComparison;
}

export function ArmorModDiffBadge({ armorMods }: ArmorModDiffBadgeProps) {
  if (!armorMods) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="armor-mod-diff-badge"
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
              Armor Mods Unavailable
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
          Armor mod comparison data is unavailable for at least one snapshot
          (legacy data missing armor socket metadata).
        </TooltipContent>
      </Tooltip>
    );
  }

  const differingSlots = ARMOR_MOD_SLOTS.filter((slot) => {
    const comparison = armorMods[slot.key];
    return comparison.available && !comparison.match;
  });
  const unavailableSlots = ARMOR_MOD_SLOTS.filter(
    (slot) => !armorMods[slot.key].available,
  );

  if (differingSlots.length > 0) {
    const slotSummary = differingSlots.map((slot) => slot.label).join(', ');
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="armor-mod-diff-badge"
            data-diff-state="differ"
            className={cn(
              badgeVariants({ variant: 'outline' }),
              'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-teal-500/50 bg-teal-500/10 px-2.5 py-1 text-xs text-teal-800 transition-colors hover:border-teal-500/80 hover:bg-teal-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-teal-300 sm:min-h-0 sm:py-0.5',
            )}
          >
            <SlidersHorizontalIcon
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3"
            />
            <span className="underline decoration-dotted underline-offset-[3px]">
              Armor Mods Differ ({slotSummary})
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-65 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-2.5 p-3 text-xs sm:w-auto sm:max-w-sm sm:text-sm">
          <div className="border-b border-border/60 pb-1.5 font-semibold">
            Armor Mod Differences
          </div>
          <ul className="flex flex-col gap-2">
            {differingSlots.map((slot) => {
              const comparison = armorMods[slot.key];
              const hasDelta =
                (comparison.removed?.length ?? 0) > 0 ||
                (comparison.added?.length ?? 0) > 0;
              return (
                <li key={slot.key} className="flex flex-col gap-0.5">
                  <span className="font-semibold text-foreground">
                    {slot.label}
                  </span>
                  <span className="text-muted-foreground">
                    {formatComparisonPerkNames(
                      hasDelta ? comparison.removed : comparison.target,
                    )}{' '}
                    -&gt;{' '}
                    {formatComparisonPerkNames(
                      hasDelta ? comparison.added : comparison.candidate,
                    )}
                  </span>
                </li>
              );
            })}
            {unavailableSlots.map((slot) => (
              <li
                key={slot.key}
                className="flex items-center justify-between gap-2 text-amber-800 dark:text-amber-300"
              >
                <span className="font-semibold">{slot.label}</span>
                <span>Unavailable</span>
              </li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (unavailableSlots.length > 0) {
    const slotSummary = unavailableSlots.map((slot) => slot.label).join(', ');
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="armor-mod-diff-badge"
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
              Armor Mods Unavailable ({slotSummary})
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
          Armor mod data is unavailable for: {slotSummary} (legacy snapshot
          missing armor socket metadata).
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-testid="armor-mod-diff-badge"
          data-diff-state="match"
          className={cn(
            badgeVariants({ variant: 'secondary' }),
            'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border border-transparent px-2.5 py-1 text-xs font-medium transition-colors hover:border-border hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:gap-1 sm:py-0.5',
          )}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
          <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">
            Armor Mods Match
          </span>
          <InfoIcon
            aria-hidden="true"
            className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
        All active armor mods match across Helmet, Gauntlets, Chest, Legs, and
        Class Item.
      </TooltipContent>
    </Tooltip>
  );
}
