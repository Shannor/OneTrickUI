import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { GEAR_WEAPON_SLOT_LABELS, formatGearCount } from '~/lib/gear-filters';
import type {
  WeaponFrameBreakdown,
  WeaponFrameGun,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import { CompactStats, StatColumns, formatWinRate } from './funnel-stats';

export interface FrameGunListProps {
  type: WeaponTypeBreakdown;
  frame: WeaponFrameBreakdown;
  onBackToTypes: () => void;
  onBackToFrames: () => void;
  onSelectGun: (gun: WeaponFrameGun) => void;
}

export function FrameGunList({
  type,
  frame,
  onBackToTypes,
  onBackToFrames,
  onSelectGun,
}: FrameGunListProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 px-4 py-2.5 text-xs">
        <button
          type="button"
          onClick={onBackToTypes}
          className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          All gun types
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <button
          type="button"
          onClick={onBackToFrames}
          className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {type.name} ({type.games})
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <span className="font-semibold text-foreground">
          {frame.name} ({formatGearCount(frame.games, 'match')} ·{' '}
          {formatWinRate(frame)} W · {frame.kd.toFixed(2)} K/D)
        </span>
      </div>

      <ul className="divide-y divide-border/60">
        {frame.guns.map((gun) => {
          const slotLabel = GEAR_WEAPON_SLOT_LABELS[gun.slot];
          const canOpen = Boolean(gun.itemHash);
          return (
            <li key={`${gun.slot}:${gun.itemHash || gun.name}`}>
              <button
                type="button"
                disabled={!canOpen}
                onClick={() => onSelectGun(gun)}
                className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:enabled:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {gun.icon && (
                    <img
                      src={setBungieUrl(gun.icon)}
                      alt=""
                      className="size-8 shrink-0 rounded"
                      loading="lazy"
                    />
                  )}
                  <div className="min-w-0">
                    <span
                      className={cn(
                        'block truncate text-sm font-semibold sm:text-base',
                        getWeaponRarityClass({ tierType: gun.tierType }) ??
                          'text-foreground',
                      )}
                    >
                      {gun.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {slotLabel} {type.name} · Sets {slotLabel} filter and
                      opens Metrics
                    </span>
                    <CompactStats {...gun} />
                  </div>
                </div>

                <StatColumns {...gun} />

                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:enabled:text-primary sm:w-28 sm:justify-end">
                  <span className="hidden sm:inline">Open metrics</span>
                  <span className="sm:hidden">Open</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-4 py-3">
        <p className="text-xs text-muted-foreground">
          Stats reflect full matches while each weapon was equipped. Pairings,
          exotic synergy, and rolls unlock once a weapon is opened.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={onBackToFrames}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to {type.name} frames
        </Button>
      </div>
    </div>
  );
}
