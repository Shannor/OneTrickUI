import type { MergedLoadoutGroup, MergedLoadoutSource } from '~/api';
import { getGearItemName } from '~/components/gear-item-pill';
import {
  type PrimaryTargetComparison,
  buildPrimaryTargetComparison,
  getCandidateComparisonNotes,
} from '~/components/similar-loadouts/similar-loadouts-utils';
import { SEMANTIC_BADGE_CLASSES } from '~/lib/semantic-colors';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

function BuildGear({ build }: { build: PrimaryTargetComparison }) {
  const slots = [
    ['Subclass', build.subclass],
    ['Kinetic', build.kineticWeapon],
    ['Energy', build.energyWeapon],
    ['Power', build.powerWeapon],
    ['Exotic armor', build.exoticArmor],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {slots.map(([label, item]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="break-words">{getGearItemName(item)}</dd>
        </div>
      ))}
    </dl>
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
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-sm">
        <strong className="tabular-nums">{count}</strong>{' '}
        {count === 1 ? 'match' : 'matches'} since merge
      </dd>
      <dd className="text-sm text-muted-foreground">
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

function ArchivedBuild({
  source,
  primary,
}: {
  source: MergedLoadoutSource;
  primary: PrimaryTargetComparison;
}) {
  const notes = getCandidateComparisonNotes(source, primary);
  return (
    <div className="flex min-w-0 flex-col gap-4 py-4">
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          Archived Source
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="min-w-0 break-words text-lg font-semibold">
            {source.snapshot.name || 'Unnamed loadout'}
          </h3>
          {source.mergedAt && source.outpacingPrimary && (
            <span
              className={`rounded-md border px-2 py-1 text-xs font-semibold ${SEMANTIC_BADGE_CLASSES.positive}`}
            >
              Played more than primary
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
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
        </p>
      </div>
      {source.mergedAt ? (
        <dl className="grid grid-cols-1 gap-3 border-l-2 border-border pl-3 sm:grid-cols-2">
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
        <p className="text-sm text-muted-foreground">
          Post-merge comparison window unavailable
        </p>
      )}
      <BuildGear build={buildPrimaryTargetComparison(source.snapshot)} />
      {notes.length > 0 && (
        <div className="space-y-1 text-sm">
          <h4 className="font-medium">Gear differences vs. primary</h4>
          <ul className="list-inside list-disc space-y-1 text-muted-foreground">
            {notes.map(({ category, label, detail }) => (
              <li key={category} className="break-words">
                {label}
                {detail && <> · {detail}</>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function MergedBuildGroup({ group }: { group: MergedLoadoutGroup }) {
  const { primary, sources } = group;
  const comparison = buildPrimaryTargetComparison(primary);
  return (
    <section
      id={`merged-${primary.id}`}
      className="scroll-mt-4 rounded-lg border px-4 sm:px-6"
    >
      <div className="space-y-3 border-b py-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Primary Loadout
          </p>
          <h2 className="break-words text-xl font-semibold">
            {primary.name || 'Unnamed loadout'}
          </h2>
        </div>
        <BuildGear build={comparison} />
      </div>
      <div className="divide-y divide-border">
        {sources.map((source) => (
          <ArchivedBuild
            key={source.snapshot.id}
            source={source}
            primary={comparison}
          />
        ))}
      </div>
    </section>
  );
}
