import {
  ActivityIcon,
  CrosshairIcon,
  type LucideIcon,
  SwordsIcon,
  TrophyIcon,
} from 'lucide-react';
import { getWinLossColorClass } from '~/components/win-loss-record';
import {
  EVEN_KD_TARGET,
  EVEN_WIN_RATE_PCT,
  type MatchPoint,
  type TelemetrySummary,
} from '~/lib/metrics';
import { cn } from '~/lib/utils';

import { type TrendMetricKey, formatSignedDelta } from './metrics-trend-config';
import { MiniSparkline } from './mini-sparkline';

export interface KpiItemDescriptor {
  key: TrendMetricKey;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  primaryValue: string;
  subText?: string | null;
  subPositive?: boolean;
  subClassName?: string;
  valueClassName: string;
  activeBorderClassName: string;
  sparkValues: number[];
  sparkColor: string;
}

export function buildKpiItems(
  summary: TelemetrySummary,
  sparkSource: MatchPoint[],
): KpiItemDescriptor[] {
  const kdDeltaText = formatSignedDelta(summary.kdDelta);
  const kdaDeltaText = formatSignedDelta(summary.kdaDelta);
  const winDeltaText = formatSignedDelta(summary.winPctDelta, '%');
  const isPositiveWin = summary.winPct >= EVEN_WIN_RATE_PCT;

  return [
    {
      key: 'kd',
      label: 'K/D',
      mobileLabel: 'K/D',
      icon: CrosshairIcon,
      primaryValue: summary.kd.toFixed(2),
      subText: kdDeltaText,
      subPositive: (summary.kdDelta ?? 0) >= 0,
      valueClassName:
        summary.kd >= EVEN_KD_TARGET
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-red-600 dark:text-red-400',
      activeBorderClassName: 'border-b-emerald-500 md:bg-emerald-500/[0.04]',
      sparkValues: sparkSource.map((p) => p.rollingKd),
      sparkColor: '#22c55e',
    },
    {
      key: 'kda',
      label: 'Efficiency',
      mobileLabel: 'Eff',
      icon: SwordsIcon,
      primaryValue: summary.kda.toFixed(2),
      subText: kdaDeltaText,
      subPositive: (summary.kdaDelta ?? 0) >= 0,
      valueClassName: 'text-sky-600 dark:text-sky-400',
      activeBorderClassName:
        'border-b-sky-500 md:bg-sky-500/[0.04] dark:border-b-sky-400 dark:md:bg-sky-400/[0.04]',
      sparkValues: sparkSource.map((p) => p.rollingKda),
      sparkColor: 'var(--chart-secondary)',
    },
    {
      key: 'winPct',
      label: 'Win Rate',
      mobileLabel: 'Win %',
      icon: TrophyIcon,
      primaryValue: `${summary.winPct}%`,
      subText: `${summary.wins}W–${summary.losses}L${winDeltaText ? ` (${winDeltaText})` : ''}`,
      subPositive: isPositiveWin,
      subClassName: getWinLossColorClass(summary.wins, summary.losses),
      valueClassName: isPositiveWin
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-red-600 dark:text-red-400',
      activeBorderClassName: isPositiveWin
        ? 'border-b-emerald-500 md:bg-emerald-500/[0.04]'
        : 'border-b-red-500 md:bg-red-500/[0.04]',
      sparkValues: sparkSource.map((p) => p.rollingWinPct),
      sparkColor: isPositiveWin ? '#22c55e' : '#ef4444',
    },
    {
      key: 'combat',
      label: 'Avg Combat / Match',
      mobileLabel: 'Combat',
      icon: ActivityIcon,
      primaryValue: `${summary.avgKills.toFixed(1)} / ${summary.avgDeaths.toFixed(1)} / ${summary.avgAssists.toFixed(1)}`,
      subText: `${summary.games} ${summary.games === 1 ? 'Match' : 'Matches'}`,
      subPositive: true,
      subClassName: 'text-muted-foreground',
      valueClassName: 'text-foreground',
      activeBorderClassName: 'border-b-primary md:bg-primary/[0.04]',
      sparkValues: sparkSource.map((p) => p.rollingKills),
      sparkColor: '#f97316',
    },
  ];
}

export interface KpiStatCellContentProps {
  item: KpiItemDescriptor;
  showSparkline: boolean;
}

export function KpiStatCellContent({
  item,
  showSparkline,
}: KpiStatCellContentProps) {
  const Icon = item.icon;
  const defaultSubClassName = item.subPositive
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-red-600 dark:text-red-400';

  const valueSizeClassName =
    item.key === 'combat'
      ? showSparkline
        ? 'whitespace-nowrap text-base sm:text-sm md:text-base xl:text-lg'
        : 'whitespace-nowrap text-base sm:text-base md:text-lg xl:text-xl'
      : 'whitespace-nowrap text-xl sm:text-2xl';

  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:hidden">
        <Icon
          className="h-3.5 w-3.5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span className="truncate">{item.mobileLabel}</span>
      </span>
      <span className="hidden items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:flex">
        <Icon
          className="h-3.5 w-3.5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
      </span>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={cn(
              'font-bold tabular-nums tracking-tight',
              valueSizeClassName,
              item.valueClassName,
            )}
          >
            {item.primaryValue}
          </span>
          {item.subText && (
            <span
              className={cn(
                'hidden whitespace-nowrap text-xs font-semibold tabular-nums md:inline',
                item.subClassName ?? defaultSubClassName,
              )}
            >
              {item.subText}
            </span>
          )}
        </div>
        {showSparkline && (
          <MiniSparkline values={item.sparkValues} stroke={item.sparkColor} />
        )}
      </div>
    </div>
  );
}

export interface TrendKpiTabsProps {
  summary: TelemetrySummary;
  sparkPoints: MatchPoint[];
  activeMetric: TrendMetricKey;
  onSelectMetric: (metric: TrendMetricKey) => void;
  isSummaryOnly: boolean;
}

export function TrendKpiTabs({
  summary,
  sparkPoints,
  activeMetric,
  onSelectMetric,
  isSummaryOnly,
}: TrendKpiTabsProps) {
  const items = buildKpiItems(summary, sparkPoints);

  if (isSummaryOnly) {
    return (
      <div
        aria-label="Performance summary stats"
        className="grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-border/60"
      >
        {items.map((item, index) => (
          <div
            key={item.key}
            className={cn(
              'flex min-w-0 items-start px-3.5 py-3 sm:px-3.5 sm:py-3.5 md:px-4 md:py-4 lg:px-5',
              index % 2 === 1 && 'border-l border-l-border/60 sm:border-l-0',
              index >= 2 && 'border-t border-t-border/60 sm:border-t-0',
            )}
          >
            <KpiStatCellContent item={item} showSparkline={false} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label="Performance metric selector"
      className="grid grid-cols-2 border-b border-border sm:grid-cols-4"
    >
      {items.map((item, index) => {
        const isSelected = activeMetric === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelectMetric(item.key)}
            className={cn(
              'flex min-h-11 min-w-0 touch-manipulation items-start border-b-2 px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-3.5 sm:py-3.5 md:px-4 md:py-4 lg:px-5',
              index % 2 === 1 && 'border-l border-l-border/60 sm:border-l-0',
              index >= 2 && 'border-t border-t-border/60 sm:border-t-0',
              index > 0 && 'sm:border-l sm:border-l-border/60',
              isSelected
                ? item.activeBorderClassName
                : 'border-b-transparent hover:bg-secondary/30',
            )}
          >
            <KpiStatCellContent item={item} showSparkline />
          </button>
        );
      })}
    </div>
  );
}
