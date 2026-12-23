import { ArrowRight, Swords } from 'lucide-react';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  type AnchorWeaponSlot,
  DEFAULT_THRESHOLDS,
  type WeaponPairingCandidate,
} from '~/lib/recommendations';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';
import {
  type MetricsCompanionPairingView,
  describeKillShareSplit,
  formatMatchCountCompact,
  formatSignedKdDelta,
  formatSignedPctDelta,
  formatSlotLabel,
  getSemanticDeltaClassName,
} from './insight-formatters';

const MIN_PAIRING_GAMES = DEFAULT_THRESHOLDS.minPairingGames;

export interface CompanionPairingCardProps {
  insight: MetricsCompanionPairingView;
  onSelectPartner?: (slot: AnchorWeaponSlot, itemHash: string) => void;
}

function PairingKillShareSection({
  anchorLabel,
  partnerName,
  anchorPct,
  partnerPct,
}: {
  anchorLabel: string;
  partnerName: string;
  anchorPct: number;
  partnerPct: number;
}) {
  const clampedAnchor = Math.max(0, Math.min(100, anchorPct));
  const clampedPartner = Math.max(0, Math.min(100 - clampedAnchor, partnerPct));

  return (
    <div className="flex flex-col gap-1.5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Kill Share
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-primary"
              aria-hidden="true"
            />
            <span className="max-w-[10rem] truncate font-medium">
              {anchorLabel}
            </span>
            <span className="font-semibold">{anchorPct}%</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
            <span className="max-w-[10rem] truncate font-medium">
              {partnerName}
            </span>
            <span className="font-semibold">{partnerPct}%</span>
          </span>
        </div>
      </div>

      <div
        className="flex h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        aria-hidden="true"
      >
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${clampedAnchor}%` }}
        />
        <div
          className="h-full bg-emerald-500 transition-all"
          style={{ width: `${clampedPartner}%` }}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {describeKillShareSplit(
          anchorLabel,
          partnerName,
          anchorPct,
          partnerPct,
        )}
      </p>
    </div>
  );
}

function AlternativePairingRow({
  candidate,
  onSelectPartner,
}: {
  candidate: WeaponPairingCandidate;
  onSelectPartner?: (slot: AnchorWeaponSlot, itemHash: string) => void;
}) {
  const iconUrl = setBungieUrl(candidate.icon);
  const rarityClass = getWeaponRarityClass({ tierType: candidate.tierType });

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
            'truncate font-sans font-medium text-foreground',
            rarityClass,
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
        {onSelectPartner && (
          <button
            type="button"
            onClick={() => onSelectPartner(candidate.slot, candidate.itemHash)}
            aria-label={`Filter pairing with ${candidate.name}`}
            className="inline-flex min-h-8 items-center text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function CompanionPairingCard({
  insight,
  onSelectPartner,
}: CompanionPairingCardProps) {
  const { top, alternatives } = insight;
  const topIconUrl = setBungieUrl(top.icon);
  const topRarityClass = getWeaponRarityClass({ tierType: top.tierType });
  const partnerSlotLabel = formatSlotLabel(insight.partnerSlot);
  const subtitle =
    insight.loadoutCount >= 2
      ? `Across ${insight.loadoutCount} loadouts and ${insight.qualifyingCount} ${partnerSlotLabel.toLowerCase()} pairings`
      : `Compared across ${insight.qualifyingCount} ${partnerSlotLabel.toLowerCase()} pairings`;

  return (
    <AnchorInsightCardFrame
      title="Best Pairing"
      subtitle={subtitle}
      tooltip={`Compares ${partnerSlotLabel} weapons paired with ${insight.anchorLabel} in at least ${MIN_PAIRING_GAMES} matches. Deltas compare the top partner against your other qualifying pairings.`}
      icon={Swords}
      tone="positive"
      action={
        onSelectPartner && (
          <button
            type="button"
            onClick={() => onSelectPartner(top.slot, top.itemHash)}
            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7"
          >
            <span>Focus pairing</span>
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
                'truncate font-sans text-sm font-semibold text-foreground',
                topRarityClass,
              )}
            >
              {top.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {top.itemTypeDisplayName ? `${top.itemTypeDisplayName} · ` : ''}
              {formatMatchCountCompact(top.games)} with {insight.anchorLabel}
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

      {top.anchorKillSharePct !== null && top.partnerKillSharePct !== null && (
        <PairingKillShareSection
          anchorLabel={insight.anchorLabel}
          partnerName={top.name}
          anchorPct={top.anchorKillSharePct}
          partnerPct={top.partnerKillSharePct}
        />
      )}

      {alternatives.length > 0 && (
        <div className="px-4 py-2.5">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Other Qualifying Pairings
          </p>
          <div className="divide-y divide-border/50">
            {alternatives.map((candidate) => (
              <AlternativePairingRow
                key={candidate.itemHash}
                candidate={candidate}
                onSelectPartner={onSelectPartner}
              />
            ))}
          </div>
        </div>
      )}
    </AnchorInsightCardFrame>
  );
}
