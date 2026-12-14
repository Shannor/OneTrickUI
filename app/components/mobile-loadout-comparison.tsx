import { ChevronDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { ComparedLoadout } from '~/api';
import { GearItemPill } from '~/components/gear-item-pill';
import {
  SubclassDiffBadge,
  getSubclassChanges,
} from '~/components/similar-loadouts/subclass-diff-badge';
import { TooltipProvider } from '~/components/ui/tooltip';
import { buildLoadoutComparisonRows } from '~/lib/loadout-comparison';
import { cn } from '~/lib/utils';

type ComparisonRows = ReturnType<typeof buildLoadoutComparisonRows>;
type GearRow = ComparisonRows['gearRows'][number];
type Snapshot = ComparedLoadout['snapshot'];
type Side = 0 | 1;

function MobileBuildPicker({
  label,
  snapshot,
  options,
  onChange,
}: {
  label: string;
  snapshot: Snapshot;
  options: Snapshot[];
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div
        className={cn(
          'relative flex min-h-12 flex-1 items-center justify-between gap-2 border-b border-border py-2 text-sm font-semibold [overflow-wrap:anywhere]',
          options.length > 2 &&
            'rounded-md border px-2.5 focus-within:ring-2 focus-within:ring-ring',
        )}
      >
        <span className="min-w-0">{snapshot.name || 'Loadout'}</span>
        {options.length > 2 && (
          <>
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <select
              aria-label={label}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              value={snapshot.id}
              onChange={(event) => onChange(event.currentTarget.value)}
            >
              {options.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name || 'Loadout'}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    </div>
  );
}

function MobileGearRow({ row }: { row: GearRow }) {
  const [first, second] = row.gear;
  const isSubclass = row.label === 'Subclass';

  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 py-2.5">
      <dt className="col-span-2 text-xs font-medium text-muted-foreground">
        {row.label}
      </dt>
      {row.gear.map((item, index) => (
        <dd className="min-w-0 self-start" key={index}>
          {item ? (
            <GearItemPill
              item={item}
              subtitle=""
              className="items-start gap-1.5 px-0 [&_span.truncate]:whitespace-normal [&_span.truncate]:[overflow-wrap:anywhere]"
            />
          ) : (
            <span className="text-sm text-muted-foreground">None equipped</span>
          )}
        </dd>
      ))}
      {isSubclass && first && second && (
        <dd className="col-span-2 [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal">
          <SubclassDiffBadge target={first} candidate={second} />
        </dd>
      )}
    </div>
  );
}

function MobileComparisonDisclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="group border-y">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      {children}
    </details>
  );
}

function MobileGearComparison({
  gearRows,
  hasPair,
}: Pick<ComparisonRows, 'gearRows'> & { hasPair: boolean }) {
  if (!hasPair) {
    return (
      <section aria-label="Gear">
        <h2 className="font-semibold">Gear</h2>
        <dl className="divide-y">
          {gearRows.map((row) => (
            <MobileGearRow key={row.label} row={row} />
          ))}
        </dl>
      </section>
    );
  }

  const changes: GearRow[] = [];
  const matches: GearRow[] = [];
  for (const row of gearRows) {
    const [first, second] = row.gear;
    const subclassChanges =
      row.label === 'Subclass' ? getSubclassChanges(first, second) : undefined;
    if (
      first?.itemHash !== second?.itemHash ||
      subclassChanges?.length ||
      subclassChanges === null
    ) {
      changes.push(row);
    } else {
      matches.push(row);
    }
  }

  return (
    <section aria-label="Gear">
      <h2 className="font-semibold">Gear changes</h2>
      {changes.length ? (
        <dl className="divide-y">
          {changes.map((row) => (
            <MobileGearRow key={row.label} row={row} />
          ))}
        </dl>
      ) : (
        <p className="py-2.5 text-sm text-muted-foreground">No gear changes.</p>
      )}
      {matches.length > 0 && (
        <MobileComparisonDisclosure title={`Matching gear (${matches.length})`}>
          <dl className="divide-y border-t">
            {matches.map((row) => (
              <MobileGearRow key={row.label} row={row} />
            ))}
          </dl>
        </MobileComparisonDisclosure>
      )}
    </section>
  );
}

export function MobileLoadoutComparison({
  items,
}: {
  items: ComparedLoadout[];
}) {
  const [selection, setSelection] = useState<[string, string]>();
  const [initial, next] = items;
  const first =
    items.find(({ snapshot }) => snapshot.id === selection?.[0]) ?? initial;
  const secondId = selection?.[1];
  const second =
    items.find(
      ({ snapshot }) =>
        snapshot.id === secondId && snapshot.id !== first?.snapshot.id,
    ) ?? (first === initial ? next : initial);
  const pair = [first, second].filter((item): item is ComparedLoadout =>
    Boolean(item),
  );
  const { gearRows, statRows } = buildLoadoutComparisonRows(pair);
  const options = items.map(({ snapshot }) => snapshot);
  const labels = ['First build', 'Second build'];

  const selectBuild = (side: Side, id: string) => {
    if (!first || !second) return;
    const firstId = first.snapshot.id;
    const secondId = second.snapshot.id;
    if (side === 0) {
      setSelection([id, id === secondId ? firstId : secondId]);
    } else {
      setSelection([id === firstId ? secondId : firstId, id]);
    }
  };

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-5">
        <section
          aria-label="Gear comparison builds"
          className={second ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2'}
        >
          {pair.map(({ snapshot }, index) => (
            <MobileBuildPicker
              key={labels[index]}
              label={labels[index]}
              snapshot={snapshot}
              options={options}
              onChange={(id) => selectBuild(index === 0 ? 0 : 1, id)}
            />
          ))}
        </section>
        <MobileGearComparison gearRows={gearRows} hasPair={Boolean(second)} />
        {statRows.length > 0 && (
          <MobileComparisonDisclosure title="Class stats">
            <dl className="divide-y border-t">
              {statRows.map(({ label, values }) => (
                <div
                  key={label}
                  className="grid grid-cols-2 gap-x-2 gap-y-0.5 py-2 text-sm tabular-nums"
                >
                  <dt className="col-span-2 text-xs text-muted-foreground">
                    {label}
                  </dt>
                  {values.map((value, index) => (
                    <dd key={labels[index]}>{value ?? '—'}</dd>
                  ))}
                </div>
              ))}
            </dl>
          </MobileComparisonDisclosure>
        )}
      </div>
    </TooltipProvider>
  );
}
