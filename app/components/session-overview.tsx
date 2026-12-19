import {
  CrosshairIcon,
  Gamepad2Icon,
  SwordsIcon,
  TrophyIcon,
} from 'lucide-react';
import type { Session } from '~/api';
import { MetricsTrendPanel } from '~/charts/metrics-trend';
import { SessionCompTrackingBanner } from '~/components/comp-tracking';
import { SessionKillShare } from '~/components/session-kill-share';
import { TooltipProvider } from '~/components/ui/tooltip';
import { WinLossRecord } from '~/components/win-loss-record';
import type { generateMatchSeries } from '~/lib/metrics';
import {
  SEMANTIC_TEXT_CLASSES,
  getEfficiencyColorClass,
  getKdColorClass,
  getWinRateColorClass,
} from '~/lib/semantic-colors';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import { cn } from '~/lib/utils';

export interface SessionOverviewProps {
  session: Session;
  matchSeries?: ReturnType<typeof generateMatchSeries>;
  isOwner?: boolean;
  className?: string;
  kills?: number;
  killBreakdown?: SessionKillBreakdown;
  killsFiltered?: boolean;
}

export function SessionOverview({
  session,
  matchSeries,
  isOwner,
  className,
  kills,
  killBreakdown,
  killsFiltered,
}: SessionOverviewProps) {
  const hasMatches = Boolean(matchSeries && matchSeries.points.length > 0);
  const gamesCount =
    matchSeries && matchSeries.summary.games > 0
      ? matchSeries.summary.games
      : (session.aggregateIds?.length ?? 0);
  const wins = matchSeries?.summary.wins ?? 0;
  const losses = gamesCount - wins;
  const winRate = matchSeries?.summary.winPct ?? 0;
  const isPositiveWinRate = winRate >= 50;
  const kd = matchSeries?.summary.kd ?? 0;
  const kda = matchSeries?.summary.kda ?? 0;
  const isPending = session.status === 'pending';

  return (
    <TooltipProvider>
      <div className={cn('flex w-full flex-col gap-6', className)}>
        <SessionCompTrackingBanner
          compTracking={session.compTracking}
          isPending={isPending}
        />

        {hasMatches && (
          <SessionOverviewStats
            gamesCount={gamesCount}
            wins={wins}
            losses={losses}
            winRate={winRate}
            isPositiveWinRate={isPositiveWinRate}
            kd={kd}
            kda={kda}
            kills={kills ?? matchSeries?.summary.kills ?? 0}
            killBreakdown={killBreakdown}
            killsFiltered={killsFiltered}
          />
        )}

        {matchSeries && matchSeries.points.length > 0 && (
          <MetricsTrendPanel
            points={matchSeries.points}
            summary={matchSeries.summary}
            isOwner={isOwner}
            hideKpiTabs
            titleOverride="Session Performance Graph"
            syncId="session-performance"
          />
        )}
      </div>
    </TooltipProvider>
  );
}

export function SessionOverviewStats({
  gamesCount,
  wins,
  losses,
  winRate,
  isPositiveWinRate,
  kd,
  kda,
  kills,
  killBreakdown,
  killsFiltered,
}: {
  gamesCount: number;
  wins: number;
  losses: number;
  winRate: number;
  isPositiveWinRate: boolean;
  kd: number;
  kda: number;
  kills: number;
  killBreakdown?: SessionKillBreakdown;
  killsFiltered?: boolean;
}) {
  return (
    <div className="grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-card p-4 shadow-sm sm:grid-cols-4 sm:p-5 md:divide-x md:divide-border/60 md:p-6">
      <div className="flex min-w-0 flex-col gap-1 md:pr-4 lg:pr-6">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Gamepad2Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Matches
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl">
            {gamesCount}
          </span>
          <WinLossRecord wins={wins} losses={losses} className="text-xs" />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1 md:px-4 lg:px-6">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Win Rate
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={cn(
              'text-xl font-bold tabular-nums tracking-tight sm:text-2xl',
              getWinRateColorClass(winRate),
            )}
          >
            {winRate}%
          </span>
          <span
            className={cn(
              'text-xs font-semibold',
              isPositiveWinRate
                ? SEMANTIC_TEXT_CLASSES.positive
                : SEMANTIC_TEXT_CLASSES.negative,
            )}
          >
            {isPositiveWinRate ? 'Positive' : 'Negative'}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1 md:px-4 lg:px-6">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <CrosshairIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          K/D
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={cn(
              'text-xl font-bold tabular-nums tracking-tight sm:text-2xl',
              getKdColorClass(kd),
            )}
          >
            {kd.toFixed(2)}
          </span>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            <SessionKillShare breakdown={killBreakdown}>
              {kills} {killsFiltered ? 'filtered kills' : 'kills'}
            </SessionKillShare>
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1 md:px-4 lg:px-6">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <SwordsIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Efficiency
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={cn(
              'text-xl font-bold tabular-nums tracking-tight sm:text-2xl',
              getEfficiencyColorClass(kda),
            )}
          >
            {kda.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}
