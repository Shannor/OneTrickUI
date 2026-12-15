import { ArrowRight, Shield } from 'lucide-react';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  type ExoticArmorPairingInsight,
  type ExoticPairingCandidate,
  MIN_EXOTIC_PAIRING_GAMES,
} from '~/lib/metrics-gear-insights';
import { cn, setBungieUrl } from '~/lib/utils';
import { EXOTIC_TIER_TYPE, getWeaponRarityClass } from '~/lib/weapon-rarity';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';
import {
  formatMatchCountCompact,
  formatSignedKdDelta,
  formatSignedPctDelta,
  getSemanticDeltaClassName,
} from './insight-formatters';

const EXOTIC_RARITY_CLASS = getWeaponRarityClass({
  tierType: EXOTIC_TIER_TYPE,
});

export interface ExoticPairingCardProps {
  insight: ExoticArmorPairingInsight;
  onSelectExoticArmor?: (itemHash: string) => void;
}

function AlternativeExoticRow({
  candidate,
  onSelectExoticArmor,
}: {
  candidate: ExoticPairingCandidate;
  onSelectExoticArmor?: (itemHash: string) => void;
}) {
  const iconUrl = setBungieUrl(candidate.icon);

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        {iconUrl && (
          <img
            src={iconUrl}
            alt=""
            className="h-5 w-5 shrink-0 rounded object-cover"
          />
        )}
        <span
          className={cn(
            'truncate font-sans font-medium',
            EXOTIC_RARITY_CLASS,
          )}
        >
          {candidate.name}
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          ({candidate.games}m)
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2 tabular-nums">
        <span className="font-semibold text-foreground">
          {candidate.winPct}% W
        </span>
        <span className="text-muted-foreground">·</span>
        <span className="font-semibold text-foreground">
          {candidate.kd.toFixed(2)} K/D
        </span>
        {onSelectExoticArmor && (
          <button
            type="button"
            onClick={() => onSelectExoticArmor(candidate.itemHash)}
            aria-label={`Filter by ${candidate.name}`}
            className="inline-flex min-h-8 items-center text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function ExoticPairingCard({
  insight,
  onSelectExoticArmor,
}: ExoticPairingCardProps) {
  const { top, alternatives } = insight;
  const topIconUrl = setBungieUrl(top.icon);

  return (
    <AnchorInsightCardFrame
      title="Best Exotic Pairing"
      subtitle={`Top Exotic across ${insight.qualifyingCount} builds with ${insight.anchorLabel}`}
      tooltip={`Compares Exotic Armor pieces worn alongside ${insight.anchorLabel} in at least ${MIN_EXOTIC_PAIRING_GAMES} matches, preserving pre-merge loadout attribution.`}
      icon={Shield}
      tone="neutral"
      action={
        onSelectExoticArmor && (
          <button
            type="button"
            onClick={() => onSelectExoticArmor(top.itemHash)}
            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7"
          >
            <span>Focus Exotic</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        )
      }
    >
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          {topIconUrl && (
            <img
              src={topIconUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-md border border-border/60 object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                'truncate font-sans text-sm font-semibold',
                EXOTIC_RARITY_CLASS,
              )}
            >
              {top.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {top.itemTypeDisplayName
                ? `${top.itemTypeDisplayName} · `
                : ''}
              {formatMatchCountCompact(top.games)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 tabular-nums">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-foreground">
              {top.winPct}%
            </span>
            <span className="text-xs text-muted-foreground">Win</span>
            <span
              className={cn(
                'text-xs font-semibold',
                getSemanticDeltaClassName(insight.winPctDelta),
              )}
            >
              ({formatSignedPctDelta(insight.winPctDelta)} vs others)
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-foreground">
              {top.kd.toFixed(2)}
            </span>
            <span className="text-xs text-muted-foreground">K/D</span>
            <span
              className={cn(
                'text-xs font-semibold',
                getSemanticDeltaClassName(insight.kdDelta),
              )}
            >
              ({formatSignedKdDelta(insight.kdDelta)})
            </span>
          </div>

          <WinLossRecord
            wins={top.wins}
            losses={top.losses}
            className="text-xs"
          />
        </div>
      </div>

      {alternatives.length > 0 && (
        <div className="px-4 py-2.5">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Other Qualifying Exotics
          </p>
          <div className="divide-y divide-border/50">
            {alternatives.map((candidate) => (
              <AlternativeExoticRow
                key={candidate.itemHash}
                candidate={candidate}
                onSelectExoticArmor={onSelectExoticArmor}
              />
            ))}
          </div>
        </div>
      )}
    </AnchorInsightCardFrame>
  );
}
