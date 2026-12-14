import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import type { LoadoutComparisonDay } from '~/api';
import {
  type ComparisonSeries,
  LOADOUT_SERIES_COLORS,
  LoadoutSeriesSwatch,
  formatComparisonMetric,
  getComparisonMetric,
} from '~/charts/loadout-breakdown-chart';
import { Button } from '~/components/ui/button';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from '~/components/ui/chart';
import { useIsMobile } from '~/hooks/use-mobile';
import type { PerformanceFilters } from '~/lib/loadout-performance';
import {
  type LoadoutTrendPoint,
  TREND_WINDOW_DAYS,
  UTC_DAY_MS,
  buildLoadoutTrend,
} from '~/lib/loadout-trend';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  MAX_WIN_RATE_PCT,
} from '~/lib/metrics';

const axisDates = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const tooltipDates = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const trendMetrics = [
  { key: 'kd', label: 'K/D' },
  { key: 'winRate', label: 'Win rate' },
] as const;
type TrendMetric = (typeof trendMetrics)[number]['key'];

function ComparisonTrendTooltip({
  point,
  series,
  metric,
}: {
  point: LoadoutTrendPoint;
  series: ComparisonSeries[];
  metric: TrendMetric;
}) {
  return (
    <div className="grid w-max max-w-[min(16rem,calc(100vw-4rem))] gap-2 rounded-lg border bg-background p-2.5 text-xs shadow-sm">
      <strong>{tooltipDates.format(point.time)}</strong>
      {series.map((build) => {
        const totals = point.totals.get(build.id);
        if (!totals) return null;
        return (
          <div key={build.id} className="flex min-w-0 items-start gap-1.5">
            <span className="pt-0.5">
              <LoadoutSeriesSwatch position={build.position} />
            </span>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-medium">{build.label}</p>
              <p className="tabular-nums text-muted-foreground">
                {formatComparisonMetric(
                  metric,
                  getComparisonMetric(metric, totals),
                )}
                {' · '}
                {totals.matchesPlayed}{' '}
                {totals.matchesPlayed === 1 ? 'match' : 'matches'}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LoadoutTrendChart({
  dailySplits,
  filters,
  series,
}: {
  dailySplits: readonly LoadoutComparisonDay[];
  filters: PerformanceFilters;
  series: ComparisonSeries[];
}) {
  const [metric, setMetric] = useState<TrendMetric>('kd');
  const isMobile = useIsMobile();
  const points = useMemo(
    () => buildLoadoutTrend(dailySplits, filters),
    [dailySplits, filters],
  );
  const config = Object.fromEntries(
    series.map((build) => [
      `build-${build.position}`,
      { label: build.label, color: LOADOUT_SERIES_COLORS[build.position] },
    ]),
  ) satisfies ChartConfig;
  const paddedDomain =
    points.length === 1
      ? [points[0].time - UTC_DAY_MS, points[0].time + UTC_DAY_MS]
      : ['dataMin', 'dataMax'];

  return (
    <section
      aria-label="Performance over time"
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-3.5 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-sans text-base font-semibold">
            Performance over time
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Each point uses the {TREND_WINDOW_DAYS} days of matching games
            ending on that date.
          </p>
        </div>
        {points.length > 0 && (
          <div
            role="group"
            aria-label="Trend metric"
            className="inline-flex items-center gap-1 rounded-lg border bg-secondary/40 p-1"
          >
            {trendMetrics.map(({ key, label }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={metric === key ? 'default' : 'ghost'}
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {points.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          No dated matches for these filters.
        </p>
      ) : (
        <>
          <ul
            aria-label="Trend legend"
            className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
          >
            {series.map(({ id, label, position }) => (
              <li key={id} className="inline-flex min-w-0 items-center gap-1.5">
                <LoadoutSeriesSwatch position={position} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {label}
                </span>
                {!points.some(({ totals }) => totals.has(id)) && (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    No matches
                  </span>
                )}
              </li>
            ))}
          </ul>

          <ChartContainer
            config={config}
            className="aspect-auto h-52 w-full min-w-0 sm:h-64 lg:h-72"
          >
            <LineChart
              accessibilityLayer
              data={points}
              margin={{ top: 8, right: 14, bottom: 4 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="time"
                type="number"
                domain={paddedDomain}
                tickFormatter={(time: number) => axisDates.format(time)}
                minTickGap={26}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={42}
                tickFormatter={(value: number) =>
                  metric === 'winRate'
                    ? formatComparisonMetric(metric, value)
                    : String(value)
                }
                domain={metric === 'winRate' ? [0, 1] : [0, 'auto']}
                tickLine={false}
                axisLine={false}
              />
              <ReferenceLine
                y={
                  metric === 'kd'
                    ? EVEN_KD_TARGET
                    : EVEN_WIN_RATE_PCT / MAX_WIN_RATE_PCT
                }
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
              />
              <ChartTooltip
                trigger={isMobile ? 'click' : 'hover'}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as
                    LoadoutTrendPoint | undefined;
                  return active && point ? (
                    <ComparisonTrendTooltip
                      point={point}
                      series={series}
                      metric={metric}
                    />
                  ) : null;
                }}
              />
              {series.map((build) => (
                <Line
                  key={build.id}
                  name={build.label}
                  dataKey={(point: LoadoutTrendPoint) => {
                    const totals = point.totals.get(build.id);
                    return totals ? getComparisonMetric(metric, totals) : null;
                  }}
                  stroke={`var(--color-build-${build.position})`}
                  strokeWidth={2.25}
                  dot={{
                    r: 3,
                    fill: `var(--color-build-${build.position})`,
                    stroke: 'hsl(var(--card))',
                    strokeWidth: 1,
                  }}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ChartContainer>
        </>
      )}
    </section>
  );
}
