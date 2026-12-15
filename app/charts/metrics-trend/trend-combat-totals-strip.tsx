import { SessionKillShare } from '~/components/session-kill-share';
import type { TelemetrySummary } from '~/lib/metrics';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import { cn } from '~/lib/utils';

export interface TrendCombatTotalsStripProps {
  summary: TelemetrySummary;
  killBreakdown?: SessionKillBreakdown;
  isSummaryOnly: boolean;
}

export function TrendCombatTotalsStrip({
  summary,
  killBreakdown,
  isSummaryOnly,
}: TrendCombatTotalsStripProps) {
  return (
    <div
      aria-label="Combat totals"
      className={cn(
        'flex flex-wrap items-center gap-x-5 gap-y-1.5 bg-secondary/15 px-3.5 py-2 text-xs sm:px-4 md:px-5',
        isSummaryOnly
          ? 'border-t border-border/60'
          : 'border-b border-border/60',
      )}
    >
      <div className="inline-flex items-center gap-1.5">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Kills
        </span>
        <SessionKillShare breakdown={killBreakdown}>
          <span className="font-bold tabular-nums text-foreground">
            {summary.kills.toLocaleString()}
          </span>
        </SessionKillShare>
      </div>

      <div className="inline-flex items-center gap-1.5">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Deaths
        </span>
        <span className="font-semibold tabular-nums text-foreground">
          {summary.deaths.toLocaleString()}
        </span>
      </div>

      <div className="inline-flex items-center gap-1.5">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Assists
        </span>
        <span className="font-semibold tabular-nums text-foreground">
          {summary.assists.toLocaleString()}
        </span>
      </div>

      <div className="inline-flex items-center gap-1.5 sm:ml-auto">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Matches
        </span>
        <span className="font-semibold tabular-nums text-foreground">
          {summary.games.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
