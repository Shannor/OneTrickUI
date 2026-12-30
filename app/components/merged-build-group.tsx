import { ArrowRight, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { MergedLoadoutGroup, MergedLoadoutSource } from '~/api';
import { GearItemPill } from '~/components/gear-item-pill';
import {
  type PrimaryTargetComparison,
  buildPrimaryTargetComparison,
  getCandidateComparisonNotes,
} from '~/components/similar-loadouts/similar-loadouts-utils';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card } from '~/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '~/components/ui/collapsible';
import { SEMANTIC_BADGE_CLASSES } from '~/lib/semantic-colors';
import { cn } from '~/lib/utils';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

function BuildGearGrid({ build }: { build: PrimaryTargetComparison }) {
  const slots = [
    ['Subclass', build.subclass],
    ['Kinetic', build.kineticWeapon],
    ['Energy', build.energyWeapon],
    ['Power', build.powerWeapon],
    ['Exotic Armor', build.exoticArmor],
  ] as const;

  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
      {slots.map(([label, item]) => (
        <GearItemPill
          key={label}
          item={item}
          label={label}
          tooltipHeading={label}
          highlight={label === 'Exotic Armor' && Boolean(item)}
        />
      ))}
    </div>
  );
}

function PostMergeUsage({
  label,
  count,
  lastPlayed,
}: {
  label: string;
  count: number;
  lastPlayed?: Date;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm text-foreground">
        <strong className="tabular-nums">{count}</strong>{' '}
        {count === 1 ? 'match' : 'matches'} since merge
      </dd>
      <dd className="text-xs text-muted-foreground">
        Last played{' '}
        {lastPlayed ? (
          <time dateTime={lastPlayed.toISOString()}>
            {dateFormat.format(lastPlayed)}
          </time>
        ) : (
          '—'
        )}
      </dd>
    </div>
  );
}

function ArchivedBuildRow({
  source,
  primary,
}: {
  source: MergedLoadoutSource;
  primary: PrimaryTargetComparison;
}) {
  const notes = getCandidateComparisonNotes(source, primary);

  return (
    <div className="flex min-w-0 flex-col gap-3 px-4 py-4 sm:px-5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 break-words text-base font-semibold tracking-tight text-foreground">
            {source.snapshot.name || 'Unnamed loadout'}
          </h3>
          {source.mergedAt && source.outpacingPrimary && (
            <span
              className={cn(
                'rounded-md border px-2 py-0.5 text-xs font-semibold',
                SEMANTIC_BADGE_CLASSES.positive,
              )}
            >
              Played more than primary
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span>
            {source.mergedAt ? (
              <>
                Merged on{' '}
                <time dateTime={source.mergedAt.toISOString()}>
                  {dateFormat.format(source.mergedAt)}
                </time>
              </>
            ) : (
              'Merge date unavailable'
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <span className="tabular-nums">{source.sourceLifetimeMatches}</span>{' '}
            lifetime {source.sourceLifetimeMatches === 1 ? 'match' : 'matches'}
          </span>
        </div>
      </div>

      {source.mergedAt ? (
        <dl className="grid grid-cols-1 gap-3 rounded-md bg-muted/40 px-3 py-2.5 sm:grid-cols-2">
          <PostMergeUsage
            label="Archived source activity"
            count={source.sourcePostMergeMatches}
            lastPlayed={source.sourcePostMergeLastPlayedAt}
          />
          <PostMergeUsage
            label="Primary loadout activity"
            count={source.primaryPostMergeMatches}
            lastPlayed={source.primaryPostMergeLastPlayedAt}
          />
        </dl>
      ) : (
        <p className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Post-merge comparison window unavailable
        </p>
      )}

      <BuildGearGrid build={buildPrimaryTargetComparison(source.snapshot)} />

      {notes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Diffs vs. primary
          </span>
          {notes.map(({ category, label, detail }) => (
            <Badge
              key={category}
              variant="outline"
              className="max-w-full whitespace-normal break-words bg-muted/30 text-xs font-normal text-foreground"
            >
              {detail ? `${label} · ${detail}` : label}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export interface MergedBuildGroupProps {
  group: MergedLoadoutGroup;
  defaultOpen?: boolean;
}

export function MergedBuildGroup({
  group,
  defaultOpen = true,
}: MergedBuildGroupProps) {
  const { primary, sources } = group;
  const comparison = buildPrimaryTargetComparison(primary);
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card id={`merged-${primary.id}`} className="scroll-mt-4 overflow-hidden">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-3 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="group flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                    !open && '-rotate-90',
                  )}
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                      {primary.name || 'Unnamed loadout'}
                    </h2>
                    <Badge variant="secondary" className="tabular-nums text-xs">
                      {sources.length}{' '}
                      {sources.length === 1 ? 'archived' : 'archived sources'}
                    </Badge>
                    {group.hasOutpacingSource && !open && (
                      <span
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-xs font-semibold',
                          SEMANTIC_BADGE_CLASSES.positive,
                        )}
                      >
                        Played more than primary
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Primary Loadout ·{' '}
                    <span className="tabular-nums">
                      {group.primaryLifetimeMatches}
                    </span>{' '}
                    primary matches ·{' '}
                    <span className="tabular-nums">
                      {group.totalBoundMatches}
                    </span>{' '}
                    total combined
                  </p>
                </div>
              </button>
            </CollapsibleTrigger>

            <Button
              asChild
              variant="ghost"
              size="sm"
              className="min-h-10 shrink-0 gap-1.5 text-xs font-semibold text-orange-700 hover:bg-primary/10 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300 sm:min-h-9"
            >
              <Link to={`../loadouts/${primary.id}`}>
                <span>View Primary</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <BuildGearGrid build={comparison} />
        </div>

        <CollapsibleContent>
          <div className="divide-y divide-border/70 border-t border-border/70">
            {sources.map((source) => (
              <ArchivedBuildRow
                key={source.snapshot.id}
                source={source}
                primary={comparison}
              />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
