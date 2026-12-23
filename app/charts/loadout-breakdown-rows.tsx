import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import {
  type ComparisonMetric,
  type ComparisonSeries,
  LoadoutPerformanceBar,
  LoadoutSeriesSwatch,
  formatComparisonMetric,
  getComparisonMetric,
  getComparisonScale,
} from '~/charts/loadout-breakdown-chart';
import {
  EMPTY_MATCH_TOTALS,
  type LoadoutBreakdownGroup,
  type MatchTotals,
  type PerformanceBreakdown,
} from '~/lib/loadout-performance';
import { cn } from '~/lib/utils';

export type BreakdownLayout = 'columns' | 'bars';

const dimensionNouns = {
  map: ['map', 'maps'],
  mode: ['mode', 'modes'],
  fireteam: ['fireteam status', 'fireteam statuses'],
} as const;

const DIMENSION_COLUMN_LABELS: Record<PerformanceBreakdown, string> = {
  map: 'Map',
  mode: 'Mode',
  fireteam: 'Fireteam status',
};

function getCoverageGroupTitle(count: number, seriesLength: number): string {
  if (count === 2 && seriesLength === 2) {
    return 'Both builds played';
  }
  if (count === 3) {
    return 'All 3 builds played';
  }
  return `${count} ${count === 1 ? 'build' : 'builds'} played`;
}

const columnCounts = [
  'grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_0.75rem]',
  'grid-cols-[minmax(0,1.25fr)_repeat(2,minmax(0,1fr))_0.75rem]',
  'grid-cols-[minmax(0,1.25fr)_repeat(3,minmax(0,1fr))_0.75rem]',
] as const;
const columnGrid =
  'grid min-w-0 items-center gap-x-1.5 px-2.5 sm:gap-x-2 sm:px-3';
const barGrid =
  'grid min-w-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_3.25rem] items-center gap-x-2';
const emptyValue = '—';

function BuildName({ label, position }: ComparisonSeries) {
  return (
    <span className="flex min-w-0 items-center gap-1" title={label}>
      <LoadoutSeriesSwatch position={position} />
      <span className="shrink-0 text-muted-foreground">{position + 1}</span>
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}

type BreakdownPoint = ComparisonSeries & {
  totals: MatchTotals;
  value: number | null;
  formatted: string;
};

function GroupDetails({
  points,
  layout,
  columns,
}: {
  points: BreakdownPoint[];
  layout: BreakdownLayout;
  columns: string;
}) {
  if (layout === 'columns') {
    return (
      <div className="grid py-2 text-xs tabular-nums">
        <div className={cn(columns, 'min-h-7')}>
          <span className="font-medium text-muted-foreground">Wins</span>
          {points.map(({ id, label, totals }) => (
            <span key={id} className="whitespace-nowrap">
              <span className="sr-only">{label}: </span>
              {totals.matchesPlayed
                ? `${totals.wins} of ${totals.matchesPlayed}`
                : emptyValue}
            </span>
          ))}
        </div>
        <div className={cn(columns, 'min-h-7')}>
          <span className="font-medium text-muted-foreground">K/D</span>
          {points.map(({ id, label, totals }) => (
            <span key={id}>
              <span className="sr-only">{label}: </span>
              {formatComparisonMetric('kd', getComparisonMetric('kd', totals))}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-1 px-2.5 py-2 text-xs tabular-nums sm:px-3">
      <div
        className={cn(
          barGrid,
          'border-b pb-1 font-medium text-muted-foreground',
        )}
      >
        <span>Build</span>
        <span>Wins</span>
        <span className="text-right">K/D</span>
      </div>
      {points.map((point) => (
        <div key={point.id} className={cn(barGrid, 'min-h-6')}>
          <BuildName {...point} />
          <span>
            {point.totals.matchesPlayed
              ? `${point.totals.wins} of ${point.totals.matchesPlayed}`
              : emptyValue}
          </span>
          <span className="text-right">
            {formatComparisonMetric(
              'kd',
              getComparisonMetric('kd', point.totals),
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

function BreakdownRow({
  group,
  name,
  series,
  metric,
  layout,
  scale,
  columns,
}: {
  group: LoadoutBreakdownGroup;
  name: string;
  series: ComparisonSeries[];
  metric: ComparisonMetric;
  layout: BreakdownLayout;
  scale: ReturnType<typeof getComparisonScale>;
  columns: string;
}) {
  const points = series.map((build) => {
    const totals = group.totals.get(build.id) ?? EMPTY_MATCH_TOTALS;
    const value = getComparisonMetric(metric, totals);
    return {
      ...build,
      totals,
      value,
      formatted: formatComparisonMetric(metric, value),
    };
  });
  const metricName = metric === 'kd' ? 'K/D' : 'Win rate';
  const description = points.map(({ label, value, formatted, totals }) =>
    value === null
      ? `${label}: no matches`
      : `${label}: ${formatted} ${metricName} over ${totals.matchesPlayed} ${totals.matchesPlayed === 1 ? 'match' : 'matches'}`,
  );
  const accessibleName = `${metricName} for ${name}. ${description.join('. ')}`;
  const chevron = (
    <ChevronDown
      aria-hidden
      className="size-3.5 shrink-0 text-muted-foreground group-open/breakdown:rotate-180"
    />
  );

  return (
    <details className="group/breakdown border-t">
      <summary
        aria-label={accessibleName}
        className={cn(
          'cursor-pointer list-none py-2.5 hover:bg-muted/45 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring group-open/breakdown:bg-muted/45 [&::-webkit-details-marker]:hidden',
          layout === 'columns'
            ? cn(columns, 'min-h-11')
            : 'grid gap-2 px-2.5 sm:px-3',
        )}
      >
        {layout === 'columns' ? (
          <>
            <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">
              {name}
            </span>
            {points.map(({ id, formatted, value }) => (
              <span
                key={id}
                className={cn(
                  'whitespace-nowrap text-sm font-semibold tabular-nums',
                  value === null && 'text-muted-foreground',
                )}
              >
                {formatted}
              </span>
            ))}
            {chevron}
          </>
        ) : (
          <>
            <span className="flex min-w-0 items-start justify-between gap-2 text-sm font-semibold">
              <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
              {chevron}
            </span>
            <span className="grid gap-1.5">
              {points.map((point) => (
                <span
                  key={point.id}
                  className={cn(barGrid, 'text-xs tabular-nums')}
                >
                  <BuildName {...point} />
                  {point.value === null ? (
                    <span
                      aria-hidden
                      className="h-2 rounded-full bg-secondary/50"
                    />
                  ) : (
                    <LoadoutPerformanceBar
                      position={point.position}
                      value={point.value}
                      scale={scale}
                    />
                  )}
                  <span
                    className={cn(
                      'text-right font-semibold',
                      point.value === null && 'text-muted-foreground',
                    )}
                  >
                    {point.formatted}
                  </span>
                </span>
              ))}
            </span>
          </>
        )}
      </summary>
      <GroupDetails points={points} layout={layout} columns={columns} />
    </details>
  );
}

function CoverageGroup({
  groups,
  title,
  series,
  layout,
  metric,
  dimension,
  maxRows,
  scale,
  labelFor,
}: {
  groups: LoadoutBreakdownGroup[];
  title: string;
  series: ComparisonSeries[];
  layout: BreakdownLayout;
  metric: ComparisonMetric;
  dimension: PerformanceBreakdown;
  maxRows: number;
  scale: ReturnType<typeof getComparisonScale>;
  labelFor: (key: string) => string;
}) {
  const headingId = useId();
  const [showAll, setShowAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = groups.length;
  const [singular, plural] = dimensionNouns[dimension];
  const columns = cn(columnGrid, columnCounts[series.length - 1]);
  const visible = showAll ? groups : groups.slice(0, maxRows);
  const remaining = count - visible.length;

  const reveal = () => {
    setShowAll(true);
    requestAnimationFrame(() => {
      list.current?.querySelectorAll('summary')[maxRows]?.focus();
    });
  };

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-xl border bg-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-2.5 py-3 sm:px-3">
        <h3 id={headingId} className="font-sans text-sm font-semibold">
          {title}
        </h3>
        <span className="text-xs text-muted-foreground">
          {count} {count === 1 ? singular : plural}
        </span>
      </div>
      {layout === 'columns' && (
        <div
          className={cn(
            columns,
            'min-h-8 border-t bg-muted/40 text-xs text-muted-foreground',
          )}
        >
          <span>{DIMENSION_COLUMN_LABELS[dimension]}</span>
          {series.map((build) => (
            <BuildName key={build.id} {...build} />
          ))}
        </div>
      )}
      <div ref={list}>
        {visible.map((group) => (
          <BreakdownRow
            key={group.key}
            group={group}
            name={labelFor(group.key)}
            series={series}
            metric={metric}
            layout={layout}
            scale={scale}
            columns={columns}
          />
        ))}
      </div>
      {remaining > 0 && (
        <div className="border-t px-2.5 sm:px-3">
          <button
            type="button"
            className="min-h-11 text-sm font-medium hover:underline"
            aria-label={`Show ${remaining} more ${remaining === 1 ? singular : plural} in ${title}`}
            onClick={reveal}
          >
            Show {remaining} more
          </button>
        </div>
      )}
    </section>
  );
}

export function LoadoutBreakdownRows({
  groups,
  series,
  layout,
  metric,
  dimension,
  isMobile,
  labelFor,
}: {
  groups: LoadoutBreakdownGroup[];
  series: ComparisonSeries[];
  layout: BreakdownLayout;
  metric: ComparisonMetric;
  dimension: PerformanceBreakdown;
  isMobile: boolean;
  labelFor: (key: string) => string;
}) {
  const byCoverage = new Map<number, LoadoutBreakdownGroup[]>();
  for (const group of groups) {
    const count = group.totals.size;
    const matching = byCoverage.get(count) ?? [];
    matching.push(group);
    byCoverage.set(count, matching);
  }
  const scale = getComparisonScale(metric);
  const maxRows = isMobile && layout === 'bars' ? 3 : 5;

  return (
    <>
      {layout === 'bars' && (
        <p className="text-xs text-muted-foreground">{scale.label}</p>
      )}
      <div
        className={cn(
          'grid min-w-0 items-start gap-3',
          layout === 'columns' && byCoverage.size > 1 && 'lg:grid-cols-2',
        )}
      >
        {[...byCoverage].map(([count, matching]) => (
          <CoverageGroup
            key={`${dimension}:${count}`}
            groups={matching}
            title={getCoverageGroupTitle(count, series.length)}
            series={series}
            layout={layout}
            metric={metric}
            dimension={dimension}
            maxRows={maxRows}
            scale={scale}
            labelFor={labelFor}
          />
        ))}
      </div>
    </>
  );
}
