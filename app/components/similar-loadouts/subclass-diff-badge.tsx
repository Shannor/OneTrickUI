import {
  AlertTriangleIcon,
  CheckCircle2,
  InfoIcon,
  LayersIcon,
} from 'lucide-react';
import type {
  ItemSnapshot,
  SlotComparison,
  Socket,
  SubclassComparison,
} from '~/api';
import { Badge, badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { isActiveSubclassSocket } from '~/hooks/use-loadout';
import { cn } from '~/lib/utils';
import { getSubclassAbilities } from '~/providers/sub-class-provider';

import { formatComparisonPerkNames } from './similar-loadouts-utils';

function getChoices(item?: ItemSnapshot) {
  const sockets = item?.details?.sockets?.filter(isActiveSubclassSocket);
  if (!sockets?.length) return undefined;
  return getSubclassAbilities(sockets);
}

function compareChoices(label: string, primary: Socket[], candidate: Socket[]) {
  const primaryHashes = new Set(primary.map((socket) => socket.plugHash));
  const candidateHashes = new Set(candidate.map((socket) => socket.plugHash));
  return {
    label,
    primaryOnly: primary.filter(
      (socket) => !candidateHashes.has(socket.plugHash),
    ),
    candidateOnly: candidate.filter(
      (socket) => !primaryHashes.has(socket.plugHash),
    ),
  };
}

function formatChoices(sockets: Socket[]) {
  return (
    sockets
      .map(({ name, plugHash }) => name || `Plug ${plugHash}`)
      .join(', ') || 'None'
  );
}

export function getSubclassChanges(
  target?: ItemSnapshot,
  candidate?: ItemSnapshot,
) {
  const primaryChoices = getChoices(target);
  const candidateChoices = getChoices(candidate);
  if (!primaryChoices && !candidateChoices) return undefined;
  if (!primaryChoices || !candidateChoices) return null;

  return [
    compareChoices('Aspects', primaryChoices.aspects, candidateChoices.aspects),
    compareChoices(
      'Fragments',
      primaryChoices.fragments,
      candidateChoices.fragments,
    ),
  ].filter(
    ({ primaryOnly, candidateOnly }) =>
      primaryOnly.length > 0 || candidateOnly.length > 0,
  );
}

function SubclassComparisonBadges({
  comparison,
}: {
  comparison: SubclassComparison;
}) {
  const slots: Array<{ label: string; slot: SlotComparison }> = [
    { label: 'Super', slot: comparison.super },
    { label: 'Aspects', slot: comparison.aspects },
    { label: 'Fragments', slot: comparison.fragments },
  ];

  const unavailableSlots = slots.filter(({ slot }) => !slot.available);
  const differingSlots = slots.filter(
    ({ slot }) => slot.available && !slot.match,
  );

  if (unavailableSlots.length === 0 && differingSlots.length === 0) {
    return (
      <Badge
        variant="secondary"
        data-testid="subclass-diff-badge"
        data-diff-state="match"
        className="min-h-7 gap-1.5 px-2.5 py-1 text-xs font-medium sm:min-h-0 sm:gap-1 sm:py-0.5"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
        <span>Super, Aspects &amp; Fragments Match</span>
      </Badge>
    );
  }

  return (
    <>
      {unavailableSlots.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-testid="subclass-unavailable-badge"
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
                {unavailableSlots.map(({ label }) => label).join(' & ')}{' '}
                Unavailable
              </span>
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs p-3 text-xs sm:text-sm">
            Subclass {unavailableSlots.map(({ label }) => label).join(', ')}{' '}
            data is unavailable for at least one snapshot (legacy data missing
            socket metadata).
          </TooltipContent>
        </Tooltip>
      )}

      {differingSlots.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              data-testid="subclass-diff-badge"
              data-diff-state="differ"
              className={cn(
                badgeVariants({ variant: 'outline' }),
                'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-primary/40 bg-primary/10 px-2.5 py-1 text-xs text-foreground transition-colors hover:border-primary/70 hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:py-0.5',
              )}
            >
              <LayersIcon
                aria-hidden="true"
                className="h-3.5 w-3.5 text-primary sm:h-3 sm:w-3"
              />
              <span className="underline decoration-dotted underline-offset-[3px]">
                {differingSlots.map(({ label }) => label).join(' & ')} Differ
              </span>
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground opacity-65 transition-opacity group-hover:opacity-100"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent className="grid w-[calc(100vw-2rem)] grid-cols-2 gap-4 p-3 text-xs sm:max-w-sm sm:text-sm">
            {(
              [
                ['Primary Target', 'primary'],
                ['This Loadout', 'candidate'],
              ] as const
            ).map(([heading, side]) => (
              <section key={side} aria-label={heading} className="min-w-0">
                <p className="mb-2 border-b border-border/60 pb-1.5 font-semibold">
                  {heading}
                </p>
                <dl className="flex flex-col gap-2">
                  {differingSlots.map(({ label, slot }) => {
                    const hasDelta =
                      (slot.removed?.length ?? 0) > 0 ||
                      (slot.added?.length ?? 0) > 0;
                    let perks = side === 'primary' ? slot.target : slot.candidate;
                    if (hasDelta) {
                      perks = side === 'primary' ? slot.removed : slot.added;
                    }
                    return (
                      <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd>{formatComparisonPerkNames(perks)}</dd>
                      </div>
                    );
                  })}
                </dl>
              </section>
            ))}
          </TooltipContent>
        </Tooltip>
      )}
    </>
  );
}

export function SubclassDiffBadge({
  candidate,
  target,
  comparison,
}: {
  candidate?: ItemSnapshot;
  target?: ItemSnapshot;
  comparison?: SubclassComparison;
}) {
  if (comparison) {
    return <SubclassComparisonBadges comparison={comparison} />;
  }

  const changes = getSubclassChanges(target, candidate);
  if (changes === undefined) return null;
  if (changes === null) {
    return <Badge variant="secondary">Subclass Details Unavailable</Badge>;
  }

  if (changes.length === 0) {
    return <Badge variant="secondary">Aspects &amp; Fragments Match</Badge>;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            badgeVariants({ variant: 'outline' }),
            'min-h-7 cursor-pointer touch-manipulation gap-1.5 border-primary/40 bg-primary/10 px-2.5 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:py-0.5',
          )}
        >
          <LayersIcon
            aria-hidden="true"
            className="h-3.5 w-3.5 text-primary sm:h-3 sm:w-3"
          />
          {changes.map(({ label }) => label).join(' & ')} Differ
        </button>
      </TooltipTrigger>
      <TooltipContent className="grid w-[calc(100vw-2rem)] grid-cols-2 gap-4 p-3 text-xs sm:max-w-sm sm:text-sm">
        {(
          [
            ['Primary Target', 'primaryOnly'],
            ['This Loadout', 'candidateOnly'],
          ] as const
        ).map(([heading, side]) => (
          <section key={side} aria-label={heading} className="min-w-0">
            <p className="mb-2 border-b border-border/60 pb-1.5 font-semibold">
              {heading}
            </p>
            <dl className="flex flex-col gap-2">
              {changes.map(({ label, [side]: sockets }) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{formatChoices(sockets)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
