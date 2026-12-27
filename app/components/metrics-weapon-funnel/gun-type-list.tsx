import { ArrowRight } from 'lucide-react';
import type { WeaponTypeBreakdown } from '~/lib/metrics-weapon-frames';

import { CompactStats, StatColumns, formatCount } from './funnel-stats';

export interface GunTypeListProps {
  types: readonly WeaponTypeBreakdown[];
  onSelectType: (weaponType: string) => void;
}

export function GunTypeList({ types, onSelectType }: GunTypeListProps) {
  const sorted = [...types]
    .filter((type) => type.frames.length > 0)
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));

  return (
    <ul className="divide-y divide-border/60">
      {sorted.map((type) => {
        const gunNames = new Set(
          type.frames.flatMap((frame) =>
            frame.guns.map((gun) => `${gun.slot}:${gun.name.toLowerCase()}`),
          ),
        );
        const weaponCount = gunNames.size;

        return (
          <li key={type.name}>
            <button
              type="button"
              onClick={() => onSelectType(type.name)}
              className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground sm:text-base">
                  {type.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatCount(type.frames.length, 'frame')}
                  {weaponCount > 0 &&
                    ` · ${formatCount(weaponCount, 'weapon')} played`}
                </span>
                <CompactStats {...type} />
              </div>

              <StatColumns {...type} />

              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary sm:w-24 sm:justify-end">
                <span className="hidden sm:inline">Pick frame</span>
                <span className="sm:hidden">
                  {formatCount(type.frames.length, 'frame')}
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
