import { ChevronDown } from 'lucide-react';
import { type ComponentProps, type ReactNode, useMemo, useState } from 'react';
import type { ComparedLoadout, LoadoutComparisonSplit } from '~/api';
import { GAME_MODE_OPTIONS } from '~/components/game-mode-selector';
import {
  EMPTY_MATCH_TOTALS,
  FIRETEAM_OPTIONS,
  type FireteamFilter,
  type MatchTotals,
  type PerformanceBreakdown,
  type PerformanceFilters,
  summarizeLoadoutPerformance,
} from '~/lib/loadout-performance';
import { parseGameMode } from '~/lib/query-params';

const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const breakdownLabels = {
  map: 'Map',
  mode: 'Mode',
  fireteam: 'Fireteam status',
} satisfies Record<PerformanceBreakdown, string>;

function ComparisonSelect({
  label,
  children,
  ...props
}: ComponentProps<'select'> & { label: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
      {label}
      <span className="relative">
        <select
          {...props}
          className="h-11 w-full appearance-none truncate rounded-md border border-input bg-background pl-3 pr-8 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </span>
    </label>
  );
}

function PerformanceRows({
  items,
  totals,
}: {
  items: ComparedLoadout[];
  totals: ReadonlyMap<string, MatchTotals>;
}) {
  return (
    <ul className="divide-y text-sm">
      {items.map(({ snapshot }) => {
        const { matchesPlayed, kills, deaths, wins } =
          totals.get(snapshot.id) ?? EMPTY_MATCH_TOTALS;
        return (
          <li
            key={snapshot.id}
            className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,2fr)] sm:items-center sm:gap-6"
          >
            <p className="min-w-0 font-semibold [overflow-wrap:anywhere]">
              {snapshot.name || 'Loadout'}
            </p>
            <dl className="grid grid-cols-3 gap-2 tabular-nums">
              <div>
                <dt className="text-xs text-muted-foreground">Matches</dt>
                <dd className="text-base font-medium">{matchesPlayed}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Win rate</dt>
                <dd className="text-base font-medium">
                  {matchesPlayed ? percent.format(wins / matchesPlayed) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">K/D</dt>
                <dd className="text-base font-medium">
                  {matchesPlayed
                    ? (deaths ? kills / deaths : kills).toFixed(2)
                    : '—'}
                </dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function groupLabel(dimension: PerformanceBreakdown, key: string) {
  if (dimension === 'mode') {
    return (
      GAME_MODE_OPTIONS.find(({ value }) => value === key)?.mobileLabel ??
      'Unknown mode'
    );
  }
  if (dimension === 'fireteam') {
    return FIRETEAM_OPTIONS[key as FireteamFilter];
  }
  return key || 'Unknown map';
}

export function ComparisonDisclosure({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group/disclosure border-t">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 font-medium [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{title}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-open/disclosure:rotate-180"
        />
      </summary>
      {children}
    </details>
  );
}

export function LoadoutPerformanceComparison({
  items,
  splits,
  filters,
  onFilter,
}: {
  items: ComparedLoadout[];
  splits: LoadoutComparisonSplit[];
  filters: PerformanceFilters;
  onFilter: (filters: PerformanceFilters) => void;
}) {
  const [dimension, setDimension] = useState<PerformanceBreakdown>('map');
  const { maps, totals, groups, unknownMatches } = useMemo(
    () => summarizeLoadoutPerformance(splits, filters, dimension),
    [splits, filters, dimension],
  );
  const selectedMapIsAvailable =
    filters.map === null || maps.includes(filters.map);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <ComparisonSelect
          label="Map"
          value={filters.map === null ? 'all' : `map:${filters.map}`}
          onChange={(event) => {
            const map = event.currentTarget.value;
            onFilter({ ...filters, map: map === 'all' ? null : map.slice(4) });
          }}
        >
          <option value="all">All maps</option>
          {!selectedMapIsAvailable && (
            <option value={`map:${filters.map}`}>
              {filters.map || 'Unknown map'}
            </option>
          )}
          {maps.map((map) => (
            <option value={`map:${map}`} key={map}>
              {map || 'Unknown map'}
            </option>
          ))}
        </ComparisonSelect>
        <ComparisonSelect
          label="Mode"
          value={filters.gameMode}
          onChange={(event) =>
            onFilter({
              ...filters,
              gameMode: parseGameMode(event.currentTarget.value),
            })
          }
        >
          {GAME_MODE_OPTIONS.map(({ value, mobileLabel }) => (
            <option key={value} value={value}>
              {mobileLabel}
            </option>
          ))}
        </ComparisonSelect>
        <ComparisonSelect
          label="Fireteam"
          value={filters.fireteam}
          onChange={(event) =>
            onFilter({
              ...filters,
              fireteam: event.currentTarget.value as FireteamFilter,
            })
          }
        >
          {Object.entries(FIRETEAM_OPTIONS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </ComparisonSelect>
      </div>
      <section aria-label="Performance" className="border-y" aria-live="polite">
        {totals.size === 0 && (
          <p className="pt-3 text-sm text-muted-foreground">
            No tracked matches for these filters.
          </p>
        )}
        <PerformanceRows items={items} totals={totals} />
        {unknownMatches > 0 && (
          <p className="pb-3 text-sm text-muted-foreground">
            Fireteam status is unknown for {unknownMatches}{' '}
            {unknownMatches === 1 ? 'match' : 'matches'} in this map and mode
            selection.
          </p>
        )}
      </section>
      <section
        aria-label="Performance breakdown"
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-1">
          <h2 className="text-lg font-semibold">Performance breakdown</h2>
          <ComparisonSelect
            label="Group by"
            value={dimension}
            onChange={(event) =>
              setDimension(event.currentTarget.value as PerformanceBreakdown)
            }
          >
            {Object.entries(breakdownLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </ComparisonSelect>
        </div>
        {groups.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No breakdown for these filters.
          </p>
        )}
        {groups.map((group) => (
          <ComparisonDisclosure
            key={`${dimension}:${group.key}`}
            title={
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span>{groupLabel(dimension, group.key)}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {group.totals.size} of {items.length} builds · {group.matches}{' '}
                  {group.matches === 1 ? 'match' : 'matches'}
                </span>
              </span>
            }
          >
            <PerformanceRows items={items} totals={group.totals} />
          </ComparisonDisclosure>
        ))}
      </section>
    </>
  );
}
