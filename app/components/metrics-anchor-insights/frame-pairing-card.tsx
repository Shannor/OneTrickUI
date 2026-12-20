import { Swords } from 'lucide-react';
import { formatGearCount } from '~/lib/gear-filters';
import {
  type FramePairing,
  MIN_FRAME_PAIRING_MATCHES,
} from '~/lib/metrics-archetype-insights';
import { setBungieUrl } from '~/lib/utils';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';

export function FramePairingCard({
  anchorLabel,
  pairings,
}: {
  anchorLabel: string;
  pairings: readonly FramePairing[];
}) {
  return (
    <AnchorInsightCardFrame
      title="Archetype Pairings"
      subtitle={`Weapon frames paired with ${anchorLabel}`}
      tooltip={`Compares companion frames played together with ${anchorLabel} in at least ${MIN_FRAME_PAIRING_MATCHES} matches each, ranked by win rate and K/D.`}
      icon={Swords}
      tone="positive"
    >
      <ul className="divide-y divide-border/50">
        {pairings.map(({ hash, name, icon, games, winPct, kd }) => {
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
                <span className="font-semibold text-foreground">{name}</span>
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
    </AnchorInsightCardFrame>
  );
}
