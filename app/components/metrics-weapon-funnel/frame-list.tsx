import { ArrowLeft, ArrowRight } from 'lucide-react';
import { formatGearCount } from '~/lib/gear-filters';
import type { WeaponTypeBreakdown } from '~/lib/metrics-weapon-frames';
import { setBungieUrl } from '~/lib/utils';

import {
  CompactStats,
  StatColumns,
  formatCount,
  formatWinRate,
} from './funnel-stats';

const MAX_FRAME_PREVIEW_GUNS = 3;

export interface FrameListProps {
  type: WeaponTypeBreakdown;
  onBack: () => void;
  onSelectFrame: (frame: string) => void;
}

export function FrameList({ type, onBack, onSelectFrame }: FrameListProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 px-4 py-2.5 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All gun types
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <span className="font-semibold text-foreground">
          {type.name} ({formatGearCount(type.games, 'match')} ·{' '}
          {formatWinRate(type)} W · {type.kd.toFixed(2)} K/D)
        </span>
      </div>

      {type.frames.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          No intrinsic frame data was recorded for {type.name} in the selected
          date range and game mode.
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {type.frames.map((frame) => {
            const previewNames = frame.guns
              .slice(0, MAX_FRAME_PREVIEW_GUNS)
              .map((gun) => gun.name)
              .join(', ');
            const remaining = frame.guns.length - MAX_FRAME_PREVIEW_GUNS;

            return (
              <li key={frame.name}>
                <button
                  type="button"
                  onClick={() => onSelectFrame(frame.name)}
                  className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {frame.icon && (
                      <img
                        src={setBungieUrl(frame.icon)}
                        alt=""
                        className="size-8 shrink-0 rounded bg-zinc-900 p-0.5"
                        loading="lazy"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground sm:text-base">
                        {frame.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatCount(frame.guns.length, 'gun')} played
                        {previewNames &&
                          ` (${previewNames}${remaining > 0 ? `, +${remaining}` : ''})`}
                      </span>
                      <CompactStats {...frame} />
                    </div>
                  </div>

                  <StatColumns {...frame} />

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary sm:w-24 sm:justify-end">
                    <span className="hidden sm:inline">
                      See {formatCount(frame.guns.length, 'gun')}
                    </span>
                    <span className="sm:hidden">Open</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
