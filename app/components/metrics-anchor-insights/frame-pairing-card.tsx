import { Swords } from 'lucide-react';
import { GEAR_WEAPON_SLOT_LABELS, formatGearCount } from '~/lib/gear-filters';
import {
  DEFAULT_THRESHOLDS,
  type FramePairingGroup,
} from '~/lib/recommendations';
import { setBungieUrl } from '~/lib/utils';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';

const MIN_FRAME_PAIRING_MATCHES = DEFAULT_THRESHOLDS.minFramePairingGames;

export function FramePairingCard({
  anchorLabel,
  pairings,
}: {
  anchorLabel: string;
  pairings: readonly FramePairingGroup[];
}) {
  return (
    <AnchorInsightCardFrame
      title="Archetype Pairings"
      subtitle={`Companion frames played with ${anchorLabel}`}
      tooltip={`Shows frames equipped in each companion slot for at least ${MIN_FRAME_PAIRING_MATCHES} matches with ${anchorLabel}. Within each slot, frames are ranked by win rate and K/D.`}
      icon={Swords}
      tone="positive"
    >
      {pairings.map(({ slot, frames }) => {
        const slotLabel = GEAR_WEAPON_SLOT_LABELS[slot];

        return (
          <section key={slot} aria-label={`${slotLabel} frame pairings`}>
            <h3 className="bg-muted/30 px-4 py-2 text-xs font-semibold">
              {slotLabel}
            </h3>
            <ul className="divide-y divide-border/50">
              {frames.map(({ hash, name, icon, games, winPct, kd }) => {
                const iconUrl = setBungieUrl(icon);
                return (
                  <li
                    key={hash}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt=""
                          className="size-6 shrink-0 rounded"
                        />
                      )}
                      <span className="font-semibold text-foreground">
                        {name}
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-x-2 tabular-nums">
                      <span className="text-muted-foreground">
                        {formatGearCount(games, 'match')}
                      </span>
                      <span>{winPct}% W</span>
                      <span>{kd.toFixed(2)} K/D</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </AnchorInsightCardFrame>
  );
}
