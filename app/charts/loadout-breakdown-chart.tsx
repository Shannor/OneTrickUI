import { calculateRatio } from '~/calculations/precision';
import { KD_BULLET_MAX_SCALE } from '~/charts/map-telemetry/map-telemetry-types';
import type { MatchTotals } from '~/lib/loadout-performance';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  MAX_WIN_RATE_PCT,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

export const COMPARISON_METRICS = [
  { value: 'winRate', label: 'Win rate' },
  { value: 'kd', label: 'K/D' },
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
  if (matchesPlayed === 0) return null;
  if (metric === 'kd') return calculateRatio(kills, deaths);
  return wins / matchesPlayed;
}

export function formatComparisonMetric(
  metric: ComparisonMetric,
  value: number | null,
): string {
  if (value === null) return '—';
  return metric === 'kd' ? value.toFixed(2) : percent.format(value);
}

export function getComparisonScale(metric: ComparisonMetric) {
  if (metric === 'kd') {
    return {
      maximum: KD_BULLET_MAX_SCALE,
      reference: EVEN_KD_TARGET,
      label: `0–${KD_BULLET_MAX_SCALE}+ K/D · dashed line at ${EVEN_KD_TARGET.toFixed(2)}`,
    };
  }
  return {
    maximum: 1,
    reference: EVEN_WIN_RATE_PCT / MAX_WIN_RATE_PCT,
    label: `0–${MAX_WIN_RATE_PCT}% · dashed line at ${EVEN_WIN_RATE_PCT}%`,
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
      <span
        className="absolute -inset-y-0.5 border-l border-dashed border-foreground/70"
        style={{ left: `${(scale.reference / scale.maximum) * 100}%` }}
      />
    </span>
  );
}
