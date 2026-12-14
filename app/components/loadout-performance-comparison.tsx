import { ChevronDown } from 'lucide-react';
import { type ComponentProps, type ReactNode, useMemo, useState } from 'react';
import type {
  ComparedLoadout,
  LoadoutComparisonMatch,
  LoadoutComparisonSplit,
} from '~/api';
import {
  COMPARISON_METRICS,
  type ComparisonMetric,
  LoadoutSeriesSwatch,
} from '~/charts/loadout-breakdown-chart';
import {
  type BreakdownLayout,
  LoadoutBreakdownRows,
} from '~/charts/loadout-breakdown-rows';
import { LoadoutOverallResults } from '~/charts/loadout-overall-results';
import { GAME_MODE_OPTIONS } from '~/components/game-mode-selector';
import { useIsMobile } from '~/hooks/use-mobile';
import { filterLoadoutMatchHistories } from '~/lib/loadout-match-history';
import {
  FIRETEAM_OPTIONS,
  type FireteamFilter,
  type PerformanceBreakdown,
  type PerformanceFilters,
  summarizeLoadoutPerformance,
} from '~/lib/loadout-performance';
import { parseGameMode } from '~/lib/query-params';
import { cn } from '~/lib/utils';

const layouts = [
  { value: 'columns', label: 'Columns' },
  { value: 'bars', label: 'Stacked bars' },
] as const;

const breakdownButtonClass =
  'min-h-10 whitespace-nowrap rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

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
  trendMatches,
  filters,
  onFilter,
}: {
  items: ComparedLoadout[];
  splits: LoadoutComparisonSplit[];
  trendMatches?: LoadoutComparisonMatch[];
  filters: PerformanceFilters;
  onFilter: (filters: PerformanceFilters) => void;
}) {
  const [dimension, setDimension] = useState<PerformanceBreakdown>('map');
  const [chartMetric, setChartMetric] = useState<ComparisonMetric>('winRate');
  const [layoutOverride, setLayoutOverride] = useState<BreakdownLayout>();
  const isMobile = useIsMobile();
  const layout = layoutOverride ?? (isMobile ? 'bars' : 'columns');
  const { maps, totals, groups } = useMemo(
    () => summarizeLoadoutPerformance(splits, filters, dimension),
    [splits, filters, dimension],
  );
  const histories = useMemo(
    () => filterLoadoutMatchHistories(trendMatches ?? [], filters),
    [trendMatches, filters],
  );
  const selectedMapIsAvailable =
    filters.map === null || maps.includes(filters.map);
  const series = items.map(({ snapshot }, position) => ({
    id: snapshot.id,
    label: snapshot.name || 'Loadout',
    position,
  }));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <ComparisonSelect
            label="Map"
            value={filters.map === null ? 'all' : `map:${filters.map}`}
            onChange={(event) => {
              const map = event.currentTarget.value;
              onFilter({
                ...filters,
                map: map === 'all' ? null : map.slice(4),
              });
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
        </div>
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
      <LoadoutOverallResults
        series={series}
        totals={totals}
        histories={histories}
      />
      <section
        aria-label="Performance breakdown"
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-1">
          <h2 className="font-sans text-lg font-semibold tracking-normal">
            Performance breakdown
          </h2>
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
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No breakdown for these filters.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <div
                role="group"
                aria-label="Breakdown metric"
                className="inline-flex gap-1 rounded-lg border bg-secondary/40 p-1"
              >
                {COMPARISON_METRICS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={chartMetric === value}
                    onClick={() => setChartMetric(value)}
                    className={cn(
                      breakdownButtonClass,
                      chartMetric === value
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div
                role="group"
                aria-label="Breakdown layout"
                className="inline-flex gap-1 rounded-lg border bg-secondary/40 p-1"
              >
                {layouts.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={layout === value}
                    onClick={() => setLayoutOverride(value)}
                    className={cn(
                      breakdownButtonClass,
                      layout === value
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <ol
              aria-label="Breakdown legend"
              className="flex flex-wrap gap-x-5 gap-y-1.5 py-1 text-sm"
            >
              {series.map(({ id, label, position }) => (
                <li
                  key={id}
                  className="inline-flex min-w-0 items-center gap-1.5"
                >
                  <LoadoutSeriesSwatch position={position} />
                  <span className="tabular-nums text-muted-foreground">
                    {position + 1}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {label}
                  </span>
                </li>
              ))}
            </ol>
            <LoadoutBreakdownRows
              groups={groups}
              series={series}
              layout={layout}
              metric={chartMetric}
              dimension={dimension}
              isMobile={isMobile}
              labelFor={(key) => groupLabel(dimension, key)}
            />
          </>
        )}
      </section>
    </>
  );
}
