import { calculateRatio } from '~/calculations/precision';
import { KD_BULLET_MAX_SCALE } from '~/charts/map-telemetry/map-telemetry-types';
import {
  EMPTY_MATCH_TOTALS,
  type MatchTotals,
} from '~/lib/loadout-performance';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  MAX_WIN_RATE_PCT,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

export const COMPARISON_METRICS = [
  { value: 'kd', label: 'K/D' },
  { value: 'winRate', label: 'Win rate' },
  { value: 'matches', label: 'Matches' },
] as const;

export type ComparisonMetric = (typeof COMPARISON_METRICS)[number]['value'];
export type ComparisonSeries = {
  id: string;
  label: string;
  position: number;
};

export const LOADOUT_SERIES_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-4)',
] as const;
const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function getComparisonMetric(
  metric: ComparisonMetric,
  totals: MatchTotals,
): number | null {
  const { matchesPlayed, kills, deaths, wins } = totals;
  if (metric === 'matches') return matchesPlayed;
  if (matchesPlayed === 0) return null;
  if (metric === 'kd') return calculateRatio(kills, deaths);
  return wins / matchesPlayed;
}

export function formatComparisonMetric(
  metric: ComparisonMetric,
  value: number | null,
): string {
  if (value === null) return '—';
  if (metric === 'kd') return value.toFixed(2);
  if (metric === 'winRate') return percent.format(value);
  return String(value);
}

export function getComparisonScale(
  metric: ComparisonMetric,
  groups: readonly { totals: ReadonlyMap<string, MatchTotals> }[],
) {
  if (metric === 'kd') {
    return {
      maximum: KD_BULLET_MAX_SCALE,
      reference: EVEN_KD_TARGET,
      label: `0–${KD_BULLET_MAX_SCALE}+ K/D · dashed line at ${EVEN_KD_TARGET.toFixed(2)}`,
    };
  }
  if (metric === 'winRate') {
    return {
      maximum: 1,
      reference: EVEN_WIN_RATE_PCT / MAX_WIN_RATE_PCT,
      label: `0–${MAX_WIN_RATE_PCT}% · dashed line at ${EVEN_WIN_RATE_PCT}%`,
    };
  }
  let maximum = 1;
  for (const { totals } of groups) {
    for (const { matchesPlayed } of totals.values()) {
      maximum = Math.max(maximum, matchesPlayed);
    }
  }
  return {
    maximum,
    reference: null,
    label: `0–${maximum} ${maximum === 1 ? 'match' : 'matches'}`,
  };
}

export function LoadoutSeriesSwatch({ position }: { position: number }) {
  return (
    <span
      aria-hidden
      className="size-2.5 shrink-0 rounded-sm"
      style={{ backgroundColor: LOADOUT_SERIES_COLORS[position] }}
    />
  );
}

export function LoadoutPerformanceBar({
  position,
  value,
  scale,
  className,
}: {
  position: number;
  value: number | null;
  scale: Pick<ReturnType<typeof getComparisonScale>, 'maximum' | 'reference'>;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('relative block h-2 rounded-full bg-secondary', className)}
    >
      {value !== null && value > 0 && (
        <span
          className="block h-full rounded-full"
          style={{
            backgroundColor: LOADOUT_SERIES_COLORS[position],
            width: `${Math.min(value / scale.maximum, 1) * 100}%`,
          }}
        />
      )}
      {scale.reference !== null && (
        <span
          className="absolute -inset-y-0.5 border-l border-dashed border-foreground/70"
          style={{ left: `${(scale.reference / scale.maximum) * 100}%` }}
        />
      )}
    </span>
  );
}

export function LoadoutBreakdownChart({
  label,
  metric,
  scale,
  series,
  totals,
}: {
  label: string;
  metric: ComparisonMetric;
  scale: ReturnType<typeof getComparisonScale>;
  series: ComparisonSeries[];
  totals: ReadonlyMap<string, MatchTotals>;
}) {
  const metricLabel = COMPARISON_METRICS.find(
    ({ value }) => value === metric,
  )?.label;
  const points = series.map((build) => {
    const row = totals.get(build.id) ?? EMPTY_MATCH_TOTALS;
    const value = getComparisonMetric(metric, row);
    const formatted = formatComparisonMetric(metric, value);
    return { ...build, value, formatted, matches: row.matchesPlayed };
  });
  const describePoint = ({
    label: name,
    value,
    formatted,
    matches,
  }: (typeof points)[number]) => {
    if (value === null) return `${name}: no matches`;
    if (metric === 'matches')
      return `${name}: ${matches} ${matches === 1 ? 'match' : 'matches'}`;
    return `${name}: ${formatted} ${metric === 'kd' ? 'K/D' : 'win rate'} over ${matches} ${matches === 1 ? 'match' : 'matches'}`;
  };

  return (
    <span
      role="img"
      aria-label={`${metricLabel} for ${label}. ${points.map(describePoint).join('; ')}`}
      className="grid min-w-0 gap-1.5"
    >
      {points.map(({ id, position, value, formatted, matches }) => (
        <span
          key={id}
          aria-hidden
          className={cn(
            'grid min-w-0 items-center gap-2 text-xs tabular-nums',
            metric === 'matches'
              ? 'grid-cols-[1.25rem_minmax(0,1fr)_3rem]'
              : 'grid-cols-[1.25rem_minmax(0,1fr)_3rem_4.25rem]',
          )}
        >
          <span className="flex items-center gap-1 text-muted-foreground">
            <LoadoutSeriesSwatch position={position} />
            {position + 1}
          </span>
          <LoadoutPerformanceBar
            position={position}
            value={value}
            scale={scale}
          />
          <span className="text-right font-semibold text-foreground">
            {formatted}
          </span>
          {metric !== 'matches' && (
            <span className="whitespace-nowrap text-right text-muted-foreground">
              {matches} {matches === 1 ? 'match' : 'matches'}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
