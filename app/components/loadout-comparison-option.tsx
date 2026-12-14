import type { CharacterSnapshot } from '~/api';
import { formatComparisonMetric } from '~/charts/loadout-breakdown-chart';
import { getExotic, getWeapons } from '~/hooks/use-loadout';
import { cn } from '~/lib/utils';

export function LoadoutComparisonOption({
  snapshot,
  matches,
  kd,
  winRate,
  checked,
  disabled,
  onChange,
}: {
  snapshot: CharacterSnapshot;
  matches?: number;
  kd?: number;
  winRate?: number;
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const name = snapshot.name || 'Loadout';
  const { armor } = getExotic(snapshot.loadout);
  const gear = [...getWeapons(snapshot.loadout).slice(0, 2), armor]
    .map((item) => item?.details?.baseInfo?.name || item?.name)
    .filter(Boolean)
    .join(' · ');

  return (
    <label
      className={cn(
        'flex min-h-16 min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5 text-sm',
        checked && 'border-primary bg-primary/5',
        disabled
          ? 'cursor-not-allowed opacity-60'
          : 'cursor-pointer touch-manipulation hover:border-primary/60',
      )}
    >
      <input
        type="checkbox"
        aria-label={`Include ${name}`}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="size-5 shrink-0 scroll-mb-32 rounded border-input accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:scroll-mb-0"
      />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-semibold [overflow-wrap:anywhere]">{name}</span>
        {gear && (
          <span className="truncate text-xs text-muted-foreground">{gear}</span>
        )}
        {matches !== undefined && (
          <span className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
            <span>
              {matches} {matches === 1 ? 'match' : 'matches'}
            </span>
            {matches > 0 && kd !== undefined && (
              <span>{formatComparisonMetric('kd', kd)} K/D</span>
            )}
            {matches > 0 && winRate !== undefined && (
              <span>{formatComparisonMetric('winRate', winRate)} win rate</span>
            )}
          </span>
        )}
      </span>
    </label>
  );
}
