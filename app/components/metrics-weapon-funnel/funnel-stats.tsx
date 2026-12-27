import type { WeaponFramePerformance } from '~/lib/metrics-weapon-frames';
import { cn } from '~/lib/utils';

const HIGH_WIN_RATE_THRESHOLD = 0.55;
const LOW_WIN_RATE_THRESHOLD = 0.45;

const winRateFormatter = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatWinRate({ games, wins }: WeaponFramePerformance): string {
  return games > 0 ? winRateFormatter.format(wins / games) : '0%';
}

export function getWinRateTone(games: number, wins: number): string {
  if (games === 0) return 'text-muted-foreground';
  const rate = wins / games;
  if (rate >= HIGH_WIN_RATE_THRESHOLD) {
    return 'text-emerald-600 dark:text-emerald-400';
  }
  if (rate < LOW_WIN_RATE_THRESHOLD) {
    return 'text-rose-600 dark:text-rose-400';
  }
  return 'text-foreground';
}

export function StatColumns({ games, wins, kd }: WeaponFramePerformance) {
  return (
    <div className="hidden items-center gap-6 tabular-nums sm:flex">
      <div className="w-16 text-right">
        <p className="text-sm font-semibold text-foreground">{games}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Matches
        </p>
      </div>
      <div className="w-16 text-right">
        <p className={cn('text-sm font-semibold', getWinRateTone(games, wins))}>
          {formatWinRate({ games, wins, kd })}
        </p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Win rate
        </p>
      </div>
      <div className="w-14 text-right">
        <p className="text-sm font-semibold text-foreground">{kd.toFixed(2)}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Net K/D
        </p>
      </div>
    </div>
  );
}

export function CompactStats({ games, wins, kd }: WeaponFramePerformance) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-muted-foreground sm:hidden">
      <span>{games}m</span>
      <span aria-hidden="true">·</span>
      <span className={getWinRateTone(games, wins)}>
        {formatWinRate({ games, wins, kd })} W
      </span>
      <span aria-hidden="true">·</span>
      <span>{kd.toFixed(2)} K/D</span>
    </span>
  );
}
