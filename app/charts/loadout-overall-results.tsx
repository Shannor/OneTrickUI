import type { CSSProperties } from 'react';
import type { LoadoutComparisonMatch } from '~/api';
import {
  type ComparisonSeries,
  LoadoutPerformanceBar,
  LoadoutSeriesSwatch,
  formatComparisonMetric,
  getComparisonMetric,
  getComparisonScale,
} from '~/charts/loadout-breakdown-chart';
import {
  type LoadoutMatchHistories,
  summarizeLoadoutKD,
} from '~/lib/loadout-match-history';
import {
  EMPTY_MATCH_TOTALS,
  type MatchTotals,
} from '~/lib/loadout-performance';
import { cn } from '~/lib/utils';

const winRateScale = getComparisonScale('winRate');
const metricPanelClass =
  'min-w-0 p-4 sm:grid sm:grid-rows-subgrid sm:[grid-row:span_var(--result-panel-rows)] sm:p-5';
const buildListClass =
  'grid gap-4 sm:grid-rows-subgrid sm:gap-0 sm:[grid-row:span_var(--result-build-rows)]';
const resultRowClass =
  'grid min-w-0 gap-1.5 sm:row-span-3 sm:grid-rows-subgrid sm:gap-0 sm:[&:not(:last-child)]:pb-4';

const kdBands = [
  {
    key: 'belowEven',
    label: 'Below 1.0',
    color: 'bg-blue-500 dark:bg-blue-200',
  },
  {
    key: 'evenToHigh',
    label: '1.0 to under 1.5',
    color: 'bg-blue-700 dark:bg-blue-400',
  },
  {
    key: 'high',
    label: '1.5 or higher',
    color: 'bg-blue-950 dark:bg-blue-600',
  },
] as const;

function ResultHeading({
  build,
  value,
}: {
  build: ComparisonSeries;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 sm:pb-1.5">
      <p className="flex min-w-0 items-baseline gap-2 text-sm font-semibold">
        <LoadoutSeriesSwatch position={build.position} />
        <span className="min-w-0 [overflow-wrap:anywhere]">{build.label}</span>
      </p>
      <strong className="shrink-0 text-base tabular-nums">{value}</strong>
    </div>
  );
}

function KDDistribution({
  history,
  matchesPlayed,
}: {
  history: readonly LoadoutComparisonMatch[];
  matchesPlayed: number;
}) {
  if (history.length === 0) {
    return (
      <>
        <span aria-hidden className="hidden h-3 sm:block" />
        <p className="text-xs text-muted-foreground sm:pt-1.5">
          {matchesPlayed ? 'Match-level K/D unavailable.' : 'No matches'}
        </p>
      </>
    );
  }

  const counts = summarizeLoadoutKD(history);
  return (
    <>
      <div
        aria-hidden
        className="flex h-3 overflow-hidden rounded-sm bg-secondary"
      >
        {kdBands.map(({ key, color }) =>
          counts[key] > 0 ? (
            <span
              key={key}
              className={cn('border-r border-card last:border-r-0', color)}
              style={{ width: `${(counts[key] / history.length) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <div className="grid gap-1.5 sm:pt-1.5">
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
          {kdBands.map(({ key, label, color }) => (
            <div key={key}>
              <dt className="sr-only">{label}</dt>
              <dd className="flex items-center gap-1.5 font-semibold">
                <span aria-hidden className={cn('size-2 rounded-sm', color)} />
                {counts[key]}
              </dd>
            </div>
          ))}
        </dl>
        {history.length < matchesPlayed && (
          <p className="text-xs text-muted-foreground">
            K/D ranges cover {history.length} of {matchesPlayed} matches.
          </p>
        )}
      </div>
    </>
  );
}

export function LoadoutOverallResults({
  series,
  totals,
  histories,
}: {
  series: ComparisonSeries[];
  totals: ReadonlyMap<string, MatchTotals>;
  histories: LoadoutMatchHistories;
}) {
  const buildRows = series.length * 3;
  const rowStyle = {
    '--result-panel-rows': buildRows + 1,
    '--result-build-rows': buildRows,
  } as CSSProperties;

  return (
    <section
      aria-label="Overall results"
      aria-live="polite"
      className="min-w-0 rounded-xl border bg-card"
    >
      <h2 className="px-4 pt-4 font-sans text-lg font-semibold tracking-normal sm:px-5 sm:pt-5">
        Overall results
      </h2>
      {totals.size === 0 ? (
        <p className="px-4 pb-4 pt-2 text-sm text-muted-foreground sm:px-5">
          No tracked matches for these filters.
        </p>
      ) : (
        <div
          className="grid min-w-0 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0"
          style={rowStyle}
        >
          <section aria-label="Win rate" className={metricPanelClass}>
            <div className="pb-4">
              <h3 className="font-semibold">Win rate</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                The dashed marker shows 50%.
              </p>
            </div>
            <ul className={buildListClass}>
              {series.map((build) => {
                const row = totals.get(build.id) ?? EMPTY_MATCH_TOTALS;
                const rate = getComparisonMetric('winRate', row);
                return (
                  <li key={build.id} className={resultRowClass}>
                    <ResultHeading
                      build={build}
                      value={formatComparisonMetric('winRate', rate)}
                    />
                    <LoadoutPerformanceBar
                      position={build.position}
                      value={rate}
                      scale={winRateScale}
                      className="h-3"
                    />
                    <p className="text-xs tabular-nums text-muted-foreground sm:pt-1.5">
                      {row.matchesPlayed
                        ? `${row.wins} ${row.wins === 1 ? 'win' : 'wins'} in ${row.matchesPlayed} ${row.matchesPlayed === 1 ? 'match' : 'matches'}`
                        : 'No matches'}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section aria-label="K/D by match" className={metricPanelClass}>
            <div className="pb-3 sm:pb-4">
              <h3 className="font-semibold">K/D by match</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Overall K/D and matches in each range.
              </p>
              <ul
                aria-label="K/D ranges"
                className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
              >
                {kdBands.map(({ key, label, color }) => (
                  <li key={key} className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={cn('size-2 rounded-sm', color)}
                    />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <ul className={buildListClass}>
              {series.map((build) => {
                const row = totals.get(build.id) ?? EMPTY_MATCH_TOTALS;
                return (
                  <li key={build.id} className={resultRowClass}>
                    <ResultHeading
                      build={build}
                      value={formatComparisonMetric(
                        'kd',
                        getComparisonMetric('kd', row),
                      )}
                    />
                    <KDDistribution
                      history={histories.get(build.id) ?? []}
                      matchesPlayed={row.matchesPlayed}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </section>
  );
}
