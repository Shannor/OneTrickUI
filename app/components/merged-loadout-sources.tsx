import { ChevronDown } from 'lucide-react';
import type { CharacterSnapshot, MergedLoadoutSource } from '~/api';
import { GearItemPill } from '~/components/gear-item-pill';
import { MergedLoadoutActionDialog } from '~/components/merged-loadout-action-dialog';
import {
  type PrimaryTargetComparison,
  buildPrimaryTargetComparison,
  getCandidateComparisonNotes,
} from '~/components/similar-loadouts/similar-loadouts-utils';
import { Badge } from '~/components/ui/badge';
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
  siblings,
  totalBoundMatches,
}: {
  source: MergedLoadoutSource;
  primary: PrimaryTargetComparison;
  siblings: MergedLoadoutSource[];
  totalBoundMatches: number;
}) {
  const notes = getCandidateComparisonNotes(source, primary);

  return (
    <Collapsible className="min-w-0 rounded-lg border">
      <CollapsibleTrigger className="group flex min-h-11 w-full items-center gap-3 rounded-lg px-4 py-3 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-data-[state=open]:rotate-0"
        />
        <span className="min-w-0 space-y-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words font-semibold">
              {source.snapshot.name || 'Unnamed loadout'}
            </span>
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
          </span>
          <span className="block text-xs text-muted-foreground">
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
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent className="flex min-w-0 flex-col gap-3 border-t px-4 py-4 data-[state=closed]:hidden">
        {source.mergedAt ? (
          <div className="space-y-1.5">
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
            <p className="text-xs text-muted-foreground">
              Post-merge activity includes matches played after tracking began.
            </p>
          </div>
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
        <div className="flex flex-wrap gap-2">
          {(['restore', 'make-primary'] as const).map((operation) => (
            <MergedLoadoutActionDialog
              key={operation}
              operation={operation}
              sourceId={source.snapshot.id}
              sourceName={source.snapshot.name || 'Unnamed loadout'}
              primaryName={primary.target.name || 'Unnamed loadout'}
              primaryFocused={primary.target.isFocused}
              siblings={siblings.map(({ snapshot }) => snapshot)}
              sourceMatches={source.sourceLifetimeMatches}
              totalMatches={totalBoundMatches}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function MergedLoadoutSources({
  primary,
  sources,
  totalBoundMatches,
}: {
  primary: CharacterSnapshot;
  sources: MergedLoadoutSource[];
  totalBoundMatches: number;
}) {
  const comparison = buildPrimaryTargetComparison(primary);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {sources.map((source) => (
        <ArchivedBuildRow
          key={source.snapshot.id}
          source={source}
          primary={comparison}
          siblings={sources.filter(
            ({ snapshot }) => snapshot.id !== source.snapshot.id,
          )}
          totalBoundMatches={totalBoundMatches}
        />
      ))}
    </div>
  );
}
