import {
  AlertTriangleIcon,
  CheckCircle2,
  InfoIcon,
  SparklesIcon,
} from 'lucide-react';
import type { ComparisonPerk, SlotComparison } from '~/api';
import { badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn, setBungieUrl } from '~/lib/utils';

export interface WeaponTraitDiffBadgeProps {
  slotLabel: 'Kinetic' | 'Energy';
  comparison: SlotComparison;
}

function PerkList({ perks, emptyText }: { perks?: ComparisonPerk[]; emptyText: string }) {
  if (!perks || perks.length === 0) {
    return <span className="text-muted-foreground">{emptyText}</span>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {perks.map((perk) => {
        const iconUrl = setBungieUrl(perk.icon);
        return (
          <li
            key={String(perk.hash)}
            className="flex items-center gap-2 text-xs text-foreground sm:text-sm"
          >
            {iconUrl && (
              <img
                src={iconUrl}
                alt=""
                aria-hidden="true"
                className="h-5 w-5 shrink-0 rounded border border-border/60 bg-zinc-900 p-0.5 object-contain"
              />
            )}
            <span className="min-w-0 break-words">{perk.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function WeaponTraitDiffBadge({
  slotLabel,
  comparison,
}: WeaponTraitDiffBadgeProps) {
  const testId = `weapon-trait-diff-${slotLabel.toLowerCase()}`;

  if (!comparison.available) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={testId}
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
              {slotLabel} Traits Unavailable
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
          Active {slotLabel.toLowerCase()} weapon trait data is unavailable for
          at least one snapshot (legacy data missing socket metadata).
        </TooltipContent>
      </Tooltip>
    );
  }

  if (comparison.match) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={testId}
            data-diff-state="match"
            className={cn(
              badgeVariants({ variant: 'secondary' }),
              'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border border-transparent px-2.5 py-1 text-xs font-medium transition-colors hover:border-border hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:gap-1 sm:py-0.5',
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
            <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">
              {slotLabel} Traits Match
            </span>
            <InfoIcon
              aria-hidden="true"
              className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
            />
          </button>
        </TooltipTrigger>
        <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-2 p-3 text-xs sm:w-auto sm:max-w-xs sm:text-sm">
          <div className="border-b border-border/60 pb-1.5 font-semibold">
            Same {slotLabel} Weapon Traits as Primary
          </div>
          <PerkList perks={comparison.candidate} emptyText="No active traits" />
        </TooltipContent>
      </Tooltip>
    );
  }

  const hasDeltaLists =
    (comparison.added?.length ?? 0) > 0 ||
    (comparison.removed?.length ?? 0) > 0;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          data-diff-state="differ"
          className={cn(
            badgeVariants({ variant: 'outline' }),
            'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-violet-500/50 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-800 transition-colors hover:border-violet-500/80 hover:bg-violet-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:text-violet-300 sm:min-h-0 sm:py-0.5',
          )}
        >
          <SparklesIcon
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3"
          />
          <span className="underline decoration-dotted underline-offset-[3px]">
            {slotLabel} Traits Differ
          </span>
          <InfoIcon
            aria-hidden="true"
            className="h-3 w-3 shrink-0 opacity-65 transition-opacity group-hover:opacity-100"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent className="grid w-[calc(100vw-2rem)] grid-cols-1 gap-3 p-3 text-xs sm:w-auto sm:max-w-sm sm:text-sm">
        <div className="border-b border-border/60 pb-1.5 font-semibold">
          {slotLabel} Active Weapon Trait Differences
        </div>
        <div className="grid grid-cols-2 gap-3">
          <section aria-label="Primary Target" className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Primary Target
            </p>
            <PerkList
              perks={hasDeltaLists ? comparison.removed : comparison.target}
              emptyText="None"
            />
          </section>
          <section aria-label="This Loadout" className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              This Loadout
            </p>
            <PerkList
              perks={hasDeltaLists ? comparison.added : comparison.candidate}
              emptyText="None"
            />
          </section>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
