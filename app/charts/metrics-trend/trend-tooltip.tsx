import React from 'react';
import { EVEN_WIN_RATE_PCT, type MatchPoint } from '~/lib/metrics';
import { cn } from '~/lib/utils';

import {
  DEFAULT_OUTCOME_DOT_RADIUS,
  FIVE_GAME_AVERAGE_LABEL,
  type TrendMetricKey,
} from './metrics-trend-config';

export interface MatchOutcomeDotProps {
  cx?: number;
  cy?: number;
  payload?: MatchPoint;
  radius?: number;
}

export function MatchOutcomeDot({
  cx,
  cy,
  payload,
  radius = DEFAULT_OUTCOME_DOT_RADIUS,
}: MatchOutcomeDotProps) {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
    return null;
  }
  const fill = payload.won ? 'var(--chart-primary)' : 'var(--chart-error)';

  return (
    <circle
      cx={cx}
      cy={cy}
      r={radius}
      fill={fill}
      stroke="hsl(var(--background))"
      strokeWidth={1.5}
    />
  );
}

export interface TrendTooltipRowProps {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  valueClassName?: string;
}

export function TrendTooltipRow({
  label,
  value,
  detail,
  valueClassName = 'font-semibold text-foreground',
}: TrendTooltipRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-2.5 sm:gap-4">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn('text-right tabular-nums', valueClassName)}>
        {value}
        {detail && (
          <>
            {' '}
            <span className="whitespace-nowrap text-[11px] font-normal text-muted-foreground">
              {detail}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

export function buildTooltipRows(
  point: MatchPoint,
  activeMetric: TrendMetricKey,
  isOwner: boolean,
): TrendTooltipRowProps[] {
  const combatSummary = `(${point.kills}K / ${point.deaths}D / ${point.assists}A)`;
  const averageLabel = isOwner
    ? FIVE_GAME_AVERAGE_LABEL.owner
    : FIVE_GAME_AVERAGE_LABEL.neutral;

  switch (activeMetric) {
    case 'kd':
      return [
        {
          label: 'This Match K/D',
          value: point.kd.toFixed(2),
          detail: combatSummary,
        },
        {
          label: averageLabel,
          value: point.rollingKd.toFixed(2),
          valueClassName: 'font-bold text-emerald-600 dark:text-emerald-400',
        },
      ];
    case 'kda':
      return [
        {
          label: 'This Match Efficiency',
          value: point.kda.toFixed(2),
          detail: combatSummary,
        },
        {
          label: averageLabel,
          value: point.rollingKda.toFixed(2),
          valueClassName: 'font-bold text-sky-600 dark:text-sky-400',
        },
      ];
    case 'winPct':
      return [
        {
          label: 'This Match K/D',
          value: `${point.kd.toFixed(2)} (${point.kills}K / ${point.deaths}D)`,
        },
        {
          label: '5-Game Win Rate',
          value: `${point.rollingWinPct}%`,
          valueClassName: cn(
            'font-bold',
            point.rollingWinPct >= EVEN_WIN_RATE_PCT
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400',
          ),
        },
      ];
    case 'combat':
      return [
        {
          label: 'This Match',
          value: `${point.kills}K / ${point.deaths}D / ${point.assists}A`,
        },
        {
          label: FIVE_GAME_AVERAGE_LABEL.neutral,
          value: `${point.rollingKills.toFixed(1)}K / ${point.rollingDeaths.toFixed(1)}D / ${point.rollingAssists.toFixed(1)}A`,
          valueClassName: 'font-bold text-foreground',
        },
      ];
  }
}

export interface TrendTooltipContentProps {
  active?: boolean;
  payload?: Array<{ payload?: MatchPoint }>;
  activeMetric: TrendMetricKey;
  isOwner: boolean;
}

export function TrendTooltipContent({
  active,
  payload,
  activeMetric,
  isOwner,
}: TrendTooltipContentProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) {
    return null;
  }

  const rows = buildTooltipRows(point, activeMetric, isOwner);

  return (
    <div className="w-max max-w-[min(252px,calc(100vw-3rem))] rounded-lg border border-border/70 bg-background/95 p-2.5 text-xs shadow-xl backdrop-blur-sm sm:min-w-52 sm:max-w-xs sm:p-3">
      <div className="flex items-center justify-between gap-2.5 border-b border-border/60 pb-2 sm:gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold text-foreground">
            Match #{point.matchIndex} · {point.location}
          </div>
          <div className="text-xs text-muted-foreground">
            {point.shortLabel.split('·')[1]?.trim() ?? point.shortLabel}
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider',
            point.won
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/15 text-red-600 dark:text-red-400',
          )}
        >
          {point.won ? 'Win' : 'Loss'}
        </span>
      </div>

      <div className="mt-2 flex flex-col gap-1.5">
        {rows.map((row) => (
          <TrendTooltipRow key={row.label} {...row} />
        ))}
      </div>
    </div>
  );
}
