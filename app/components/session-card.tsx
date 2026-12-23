import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CrosshairIcon,
  Gamepad2Icon,
  RadioIcon,
  SwordsIcon,
  TrophyIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { Session, SessionSummary, SessionWeaponSummary } from '~/api';
import { SessionCompTrackingBanner } from '~/components/comp-tracking';
import { SessionCardCompanions } from '~/components/session-companions';
import { SessionDate } from '~/components/session-date';
import { SessionKillShare } from '~/components/session-kill-share';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent } from '~/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  SEMANTIC_TEXT_CLASSES,
  getEfficiencyColorClass,
  getKdColorClass,
  getWinRateColorClass,
} from '~/lib/semantic-colors';
import {
  type SessionKillBreakdown,
  getSessionSummaryKillBreakdown,
} from '~/lib/session-kill-share';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

export interface SessionCardProps {
  onClick: () => void | Promise<void>;
  session: Session;
  classname?: string;
  context?: ReactNode;
}

export function SessionCard({
  session,
  classname,
  onClick,
  context,
}: SessionCardProps) {
  const isPending = session.status === 'pending';
  const hasSummary = Boolean(session.summary);

  return (
    <Card
      className={cn(
        'group w-full min-w-0 cursor-pointer overflow-hidden border transition-all duration-200 hover:border-primary hover:shadow-lg',
        classname,
      )}
      onClick={onClick}
    >
      <CardContent className="flex w-full min-w-0 flex-col gap-4 p-4 sm:p-5 md:p-6 lg:p-7">
        <SessionCardHeader session={session} isPending={isPending} />

        <SessionCompTrackingBanner
          compTracking={session.compTracking}
          isPending={isPending}
          variant="inline"
        />

        {context}

        {hasSummary && session.summary ? (
          <SessionCardSummary summary={session.summary} />
        ) : (
          <SessionCardFallback session={session} />
        )}

        <SessionCardFooter isPending={isPending} />
      </CardContent>
    </Card>
  );
}

export function SessionCardHeader({
  session,
  isPending,
}: {
  session: Session;
  isPending: boolean;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-2 border-b border-border/50 pb-3.5">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-xl lg:text-2xl">
            {session.name ||
              (isPending ? 'Active Session' : 'Completed Session')}
          </h3>
          {session.description && (
            <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm lg:text-base">
              {session.description}
            </p>
          )}
        </div>

        {isPending ? (
          <Badge className="shrink-0 animate-pulse gap-1 bg-primary px-2.5 py-0.5 text-xs text-primary-foreground lg:px-3 lg:py-1 lg:text-sm">
            <RadioIcon className="h-3 w-3 lg:h-4 lg:w-4" />
            Active
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="shrink-0 gap-1 px-2.5 py-0.5 text-xs lg:px-3 lg:py-1 lg:text-sm"
          >
            <CheckCircle2Icon className="h-3 w-3 text-muted-foreground lg:h-4 lg:w-4" />
            Completed
          </Badge>
        )}
      </div>

      <SessionDate
        startedAt={session.startedAt}
        completedAt={session.completedAt}
      />
    </div>
  );
}

export function SessionCardSummary({ summary }: { summary: SessionSummary }) {
  const killBreakdown = getSessionSummaryKillBreakdown(summary);
  const totalMatches = summary.totalMatches ?? 0;
  const wins = summary.wins ?? 0;
  const losses =
    summary.losses ?? (totalMatches > wins ? totalMatches - wins : 0);

  const calculatedWinRate = calculateSessionWinRate(
    summary.winRate,
    wins,
    totalMatches,
  );

  const isPositiveWinRate = calculatedWinRate >= 50;
  const hasModes = Boolean(
    summary.modesPlayed && summary.modesPlayed.length > 0,
  );
  const hasWeapons = Boolean(
    summary.topWeapons && summary.topWeapons.length > 0,
  );
  const hasContext = hasModes || hasWeapons || summary.kills != null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 lg:gap-5">
      <div className="grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 md:divide-x md:divide-border/60">
        <div className="flex min-w-0 flex-col gap-1 md:pr-4 lg:pr-6">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Gamepad2Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
            Matches
          </span>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl">
              {totalMatches}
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
                getWinRateColorClass(calculatedWinRate),
              )}
            >
              {calculatedWinRate}%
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

        <div className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1 md:px-4 lg:px-6">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <CrosshairIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
            K/D
          </span>
          <div className="flex flex-wrap items-baseline gap-2">
            <span
              className={cn(
                'text-xl font-bold tabular-nums tracking-tight sm:text-2xl',
                getKdColorClass(summary.kdRatio),
              )}
            >
              {summary.kdRatio == null ? '--' : summary.kdRatio.toFixed(2)}
            </span>
            {summary.kdaRatio != null && (
              <span
                className={cn(
                  'text-xs font-medium tabular-nums',
                  getEfficiencyColorClass(summary.kdaRatio),
                )}
              >
                ({summary.kdaRatio.toFixed(2)} Eff)
              </span>
            )}
          </div>
        </div>
      </div>

      {hasContext && (
        <div className="flex w-full min-w-0 flex-col gap-3 border-t border-border/50 pt-3.5 md:grid md:grid-cols-2 md:gap-6 lg:gap-8">
          {hasModes && <SessionCardModes modes={summary.modesPlayed!} />}

          {hasWeapons && (
            <SessionCardTopWeapons
              weapons={summary.topWeapons!}
              killBreakdown={killBreakdown}
            />
          )}
          {!hasWeapons && summary.kills != null && (
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground lg:text-sm">
                K/D/A Breakdown
              </span>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground lg:text-sm">
                <SwordsIcon className="h-3.5 w-3.5 shrink-0 text-primary lg:h-4 lg:w-4" />
                <SessionKillShare breakdown={killBreakdown}>
                  <span className="truncate">
                    {summary.kills} K / {summary.deaths ?? 0} D /{' '}
                    {summary.assists ?? 0} A
                  </span>
                </SessionKillShare>
              </div>
            </div>
          )}
        </div>
      )}

      <SessionCardCompanions
        companions={summary.companions}
        totalMatches={summary.totalMatches}
      />
    </div>
  );
}

export function SessionCardModes({ modes }: { modes: string[] }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 md:gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground lg:text-sm">
        Modes
      </span>
      <div className="flex flex-wrap items-center gap-1.5 md:gap-2 lg:gap-2.5">
        {modes.map((mode) => (
          <Badge
            key={mode}
            variant="secondary"
            className="max-w-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider md:px-2.5 md:py-1 md:text-xs lg:px-3 lg:py-1 lg:text-xs"
          >
            <span className="truncate">{mode}</span>
          </Badge>
        ))}
      </div>
    </div>
  );
}

export function SessionCardTopWeapons({
  weapons,
  killBreakdown,
}: {
  weapons: SessionWeaponSummary[];
  killBreakdown?: SessionKillBreakdown;
}) {
  return (
    <TooltipProvider>
      <div className="flex w-full min-w-0 flex-col gap-1.5 md:gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground lg:text-sm">
          <SessionKillShare breakdown={killBreakdown}>
            <span>Top Guns</span>
          </SessionKillShare>
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 md:gap-x-4">
          {weapons.slice(0, 3).map((weapon, idx) => {
            const iconUrl = setBungieUrl(weapon.icon);
            const name = weapon.name || 'Weapon';
            return (
              <Tooltip key={weapon.name || idx}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex min-h-9 min-w-0 shrink-0 cursor-pointer touch-manipulation items-center gap-1.5 py-0.5 text-xs font-medium transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 md:text-sm lg:text-base"
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={name}
                        className="h-5 w-5 shrink-0 rounded object-cover md:h-6 md:w-6 lg:h-8 lg:w-8"
                      />
                    ) : null}
                    <span
                      className={cn(
                        'max-w-[110px] truncate font-sans text-xs font-semibold md:max-w-[140px] lg:max-w-[180px] lg:text-sm',
                        getWeaponRarityClass(weapon),
                      )}
                    >
                      {name}
                    </span>
                    {weapon.kills != null && (
                      <span className="shrink-0 text-xs text-muted-foreground lg:text-sm">
                        ({weapon.kills})
                      </span>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs lg:text-sm">
                    {name}{' '}
                    {weapon.kills == null ? '' : `- ${weapon.kills} Kills`}
                  </p>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </TooltipProvider>
  );
}

export function SessionCardFallback({ session }: { session: Session }) {
  const gamesCount = session.aggregateIds?.length ?? 0;

  return (
    <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground lg:text-base">
      <Gamepad2Icon className="h-4 w-4 shrink-0 text-primary lg:h-5 lg:w-5" />
      <span>Matches:</span>
      <span className="text-base font-bold tabular-nums text-foreground">
        {gamesCount}
      </span>
    </div>
  );
}

function calculateSessionWinRate(
  rawWinRate: number | undefined,
  wins: number,
  totalMatches: number,
): number {
  if (rawWinRate === undefined) {
    return totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;
  }
  return rawWinRate <= 1
    ? Math.round(rawWinRate * 100)
    : Math.round(rawWinRate);
}

export function SessionCardFooter({ isPending }: { isPending: boolean }) {
  return (
    <div className="flex min-w-0 items-center justify-end gap-1.5 text-xs font-semibold text-primary transition-all group-hover:translate-x-0.5 lg:text-sm">
      <span className="truncate">
        {isPending ? 'View Active Session' : 'View Session Summary'}
      </span>
      <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-1 lg:h-4 lg:w-4" />
    </div>
  );
}
