import { LayersIcon } from 'lucide-react';
import type { ItemSnapshot, Socket } from '~/api';
import { Badge, badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { isActiveSubclassSocket } from '~/hooks/use-loadout';
import { cn } from '~/lib/utils';
import { getSubclassAbilities } from '~/providers/sub-class-provider';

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

export function SubclassDiffBadge({
  candidate,
  target,
}: {
  candidate?: ItemSnapshot;
  target?: ItemSnapshot;
}) {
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
