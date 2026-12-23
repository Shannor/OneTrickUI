import {
  ArrowRight,
  GitCompareArrows,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  DEFAULT_THRESHOLDS,
  type NormalizedTraitPerk,
  type RollModeWinner,
  type RollPerformanceStats,
  type WeaponRollCandidate,
  type WeaponRollComparisonInsight,
} from '~/lib/recommendations';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import { AnchorInsightCardFrame } from './anchor-insight-card-frame';
import {
  formatMatchCountCompact,
  formatSignedKdDelta,
  formatSignedPctDelta,
  getSemanticDeltaClassName,
} from './insight-formatters';
import { formatRollLabel, formatRollModeBucketLabel } from './roll-formatters';
import { SharedTraitPerksPopover } from './shared-trait-perks-popover';

const MIN_ROLL_COMPARISON_GAMES = DEFAULT_THRESHOLDS.minRollComparisonGames;
const MIN_ROLL_MODE_SPLIT_GAMES = DEFAULT_THRESHOLDS.minRollModeSplitGames;

export interface RollComparisonCardProps {
  insight: WeaponRollComparisonInsight;
  selectedRollKey?: string;
  onSelectRoll?: (rollKey: string) => void;
}

function TraitPerkBadgeList({
  perks,
  sharedPerks,
  copyIndex,
}: {
  perks: readonly NormalizedTraitPerk[];
  sharedPerks?: readonly NormalizedTraitPerk[];
  copyIndex?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {perks.map((perk) => {
        const iconUrl = setBungieUrl(perk.icon);
        return (
          <span
            key={perk.hash}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/70 bg-secondary/40 px-2 py-0.5 font-sans text-xs font-medium text-foreground"
          >
            {iconUrl && (
              <img
                src={iconUrl}
                alt=""
                className="h-4 w-4 shrink-0 rounded-full bg-zinc-900 object-contain p-0.5 dark:bg-transparent dark:p-0"
              />
            )}
            <span className="truncate">{perk.name}</span>
          </span>
        );
      })}
      {sharedPerks && sharedPerks.length > 0 && (
        <SharedTraitPerksPopover perks={sharedPerks} />
      )}
      {copyIndex !== undefined && (
        <span className="inline-flex items-center rounded-md border border-border/60 px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground">
          Copy #{copyIndex}
        </span>
      )}
    </div>
  );
}

function ModeWinnerColumn({
  modeLabel,
  sizeTag,
  winner,
  candidate,
}: {
  modeLabel: string;
  sizeTag: '3v3' | '6v6';
  winner?: RollModeWinner;
  candidate?: WeaponRollCandidate;
}) {
  if (!winner || !candidate) {
    return (
      <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-sans text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {modeLabel}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {sizeTag}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Needs {MIN_ROLL_MODE_SPLIT_GAMES}+ {modeLabel} matches on 2+ rolls.
        </p>
      </div>
    );
  }

  const primaryDelta =
    winner.winPctDelta !== 0
      ? {
          text: `${formatSignedPctDelta(winner.winPctDelta)} Win`,
          value: winner.winPctDelta,
        }
      : {
          text: `${formatSignedKdDelta(winner.kdDelta)} K/D`,
          value: winner.kdDelta,
        };

  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-sans text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {modeLabel}
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {sizeTag}
        </span>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
        <span className="truncate font-sans font-semibold text-foreground">
          {formatRollLabel(candidate)}
        </span>
        <span
          className={cn(
            'shrink-0 font-semibold tabular-nums',
            getSemanticDeltaClassName(primaryDelta.value),
          )}
        >
          {primaryDelta.text}
        </span>
      </div>
    </div>
  );
}

function CompactModeBreakdown({
  label,
  stats,
  isLeader,
}: {
  label: string;
  stats: RollPerformanceStats;
  isLeader: boolean;
}) {
  if (stats.games === 0) {
    return null;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
      <span
        className={cn(
          'font-semibold',
          isLeader
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-foreground/80',
        )}
      >
        {label}:
      </span>
      <span>{stats.winPct}% W</span>
      <span>·</span>
      <span>{stats.kd.toFixed(2)} K/D</span>
      {stats.critKillPct !== null && (
        <>
          <span>·</span>
          <span>{stats.critKillPct}% Crit</span>
        </>
      )}
      <span>({stats.games}m)</span>
    </span>
  );
}

function RollComparisonRow({
  candidate,
  isTop,
  isThreeVsThreeWinner,
  isSixVsSixWinner,
  isSelected,
  onSelectRoll,
}: {
  candidate: WeaponRollCandidate;
  isTop: boolean;
  isThreeVsThreeWinner: boolean;
  isSixVsSixWinner: boolean;
  isSelected: boolean;
  onSelectRoll?: (rollKey: string) => void;
}) {
  const displayPerks =
    candidate.differentiatingPerks.length > 0
      ? candidate.differentiatingPerks
      : candidate.traitPerks;
  const label = formatRollLabel(candidate);
  const hasModeDetail =
    candidate.threeVsThree.games > 0 || candidate.sixVsSix.games > 0;
  const rowThreeVsThreeLabel = formatRollModeBucketLabel(
    'threeVsThree',
    candidate.threeVsThree.modes,
  ).label;
  const rowSixVsSixLabel = formatRollModeBucketLabel(
    'sixVsSix',
    candidate.sixVsSix.modes,
  ).label;

  return (
    <div
      data-focused={isSelected ? 'true' : undefined}
      className={cn(
        'flex flex-col gap-1.5 py-2.5 text-xs',
        isSelected && '-mx-2 rounded-md bg-primary/5 px-2',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {displayPerks.slice(0, 2).map((perk) => {
            const iconUrl = setBungieUrl(perk.icon);
            return iconUrl ? (
              <img
                key={perk.hash}
                src={iconUrl}
                alt=""
                className="h-4 w-4 shrink-0 rounded-full bg-zinc-900 object-contain p-0.5 dark:bg-transparent dark:p-0"
              />
            ) : null;
          })}
          <span className="truncate font-sans font-medium text-foreground">
            {label}
          </span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            ({candidate.overall.games}m)
          </span>
          {isTop && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Top
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 tabular-nums">
          <span className="font-semibold text-foreground">
            {candidate.overall.winPct}% W
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="font-semibold text-foreground">
            {candidate.overall.kd.toFixed(2)} K/D
          </span>
          {candidate.overall.critKillPct !== null && (
            <>
              <span className="text-muted-foreground">·</span>
              <span className="font-semibold text-foreground">
                {candidate.overall.critKillPct}% Crit
              </span>
            </>
          )}
          {onSelectRoll && (
            <button
              type="button"
              onClick={() => onSelectRoll(isSelected ? '' : candidate.rollKey)}
              aria-label={
                isSelected
                  ? `Clear roll filter for ${label}`
                  : `Focus roll ${label}`
              }
              aria-pressed={isSelected}
              className="inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-primary transition-colors hover:bg-secondary/60 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
            >
              {isSelected ? (
                <>
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>Focused</span>
                </>
              ) : (
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {hasModeDetail && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <CompactModeBreakdown
            label={rowThreeVsThreeLabel}
            stats={candidate.threeVsThree}
            isLeader={isThreeVsThreeWinner}
          />
          <CompactModeBreakdown
            label={rowSixVsSixLabel}
            stats={candidate.sixVsSix}
            isLeader={isSixVsSixWinner}
          />
        </div>
      )}
    </div>
  );
}

export function RollComparisonCard({
  insight,
  selectedRollKey = '',
  onSelectRoll,
}: RollComparisonCardProps) {
  const { top, alternatives } = insight;
  const allCandidates = [top, ...alternatives];

  const threeVsThreeLeader = insight.threeVsThreeWinner?.candidate;
  const sixVsSixLeader = insight.sixVsSixWinner?.candidate;

  const hasAnyModeActivity =
    Boolean(threeVsThreeLeader || sixVsSixLeader) ||
    allCandidates.some(
      (candidate) =>
        candidate.threeVsThree.games > 0 || candidate.sixVsSix.games > 0,
    );
  const showSharedPopover =
    insight.sharedTraitPerks.length > 0 &&
    allCandidates.some(
      (candidate) => candidate.differentiatingPerks.length > 0,
    );

  const weaponIconUrl = setBungieUrl(insight.weaponIcon);
  const weaponRarityClass = getWeaponRarityClass({
    tierType: insight.weaponTierType,
  });
  const topPerks =
    top.differentiatingPerks.length > 0
      ? top.differentiatingPerks
      : top.traitPerks;
  const isTopFocused = selectedRollKey === top.rollKey;

  const threeVsThreeDisplay = formatRollModeBucketLabel(
    'threeVsThree',
    insight.threeVsThreeWinner?.modes ?? insight.threeVsThreeModes,
  );
  const sixVsSixDisplay = formatRollModeBucketLabel(
    'sixVsSix',
    insight.sixVsSixWinner?.modes ?? insight.sixVsSixModes,
  );

  const subtitle = `Comparing ${insight.qualifyingCount} rolls of ${insight.weaponName} · ${formatMatchCountCompact(insight.totalAttributedMatches)}`;

  return (
    <AnchorInsightCardFrame
      title="Roll vs. Roll"
      subtitle={subtitle}
      tooltip={`Compares distinct rolls and perk toggles of ${insight.weaponName} with at least ${MIN_ROLL_COMPARISON_GAMES} matches each. Mode splits group 3v3 (Comp & Trials) and 6v6 (Control & Iron Banner) with at least ${MIN_ROLL_MODE_SPLIT_GAMES} matches per mode, labeled by the playlists you played. Crit % tracks weapon precision final blows divided by weapon kills.`}
      icon={SlidersHorizontal}
      tone="positive"
      action={
        onSelectRoll && (
          <button
            type="button"
            onClick={() => onSelectRoll(isTopFocused ? '' : top.rollKey)}
            className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7"
          >
            <span>{isTopFocused ? 'Show all rolls' : 'Focus top roll'}</span>
            {isTopFocused ? (
              <X className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        )
      }
    >
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <div className="flex items-start gap-3">
          {weaponIconUrl && (
            <img
              src={weaponIconUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-md border border-border/60 object-cover"
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p
                className={cn(
                  'truncate font-sans text-sm font-semibold text-foreground',
                  weaponRarityClass,
                )}
              >
                {insight.weaponName}
              </p>
              <span className="text-xs tabular-nums text-muted-foreground">
                Top roll · {formatMatchCountCompact(top.overall.games)}
              </span>
            </div>
            <TraitPerkBadgeList
              perks={topPerks}
              sharedPerks={
                top.differentiatingPerks.length > 0
                  ? insight.sharedTraitPerks
                  : undefined
              }
              copyIndex={top.copyIndex}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 tabular-nums">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold text-foreground">
              {top.overall.winPct}%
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
              {top.overall.kd.toFixed(2)}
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

          {top.overall.critKillPct !== null && (
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-foreground">
                {top.overall.critKillPct}%
              </span>
              <span className="text-xs text-muted-foreground">
                Crit ({top.overall.precisionKills}/{top.overall.weaponKills})
              </span>
              {insight.critKillPctDelta !== null && (
                <span
                  className={cn(
                    'text-xs font-semibold',
                    getSemanticDeltaClassName(insight.critKillPctDelta),
                  )}
                >
                  ({formatSignedPctDelta(insight.critKillPctDelta)})
                </span>
              )}
            </div>
          )}

          <WinLossRecord
            wins={top.overall.wins}
            losses={top.overall.losses}
            className="text-xs"
          />
        </div>
      </div>

      {insight.hasModeSplitDivergence &&
        threeVsThreeLeader &&
        sixVsSixLeader && (
          <div className="flex items-start gap-2 bg-primary/5 px-4 py-2.5 text-xs text-foreground">
            <GitCompareArrows
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <span className="font-semibold">Mode-specific winners:</span>{' '}
              <span className="font-medium">
                {formatRollLabel(threeVsThreeLeader)}
              </span>{' '}
              leads {threeVsThreeDisplay.label} (
              {threeVsThreeLeader.threeVsThree.winPct}% W ·{' '}
              {threeVsThreeLeader.threeVsThree.kd.toFixed(2)} K/D), while{' '}
              <span className="font-medium">
                {formatRollLabel(sixVsSixLeader)}
              </span>{' '}
              leads {sixVsSixDisplay.label} ({sixVsSixLeader.sixVsSix.winPct}% W
              · {sixVsSixLeader.sixVsSix.kd.toFixed(2)} K/D).
            </p>
          </div>
        )}

      {hasAnyModeActivity && (
        <div className="grid grid-cols-1 divide-y divide-border/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <ModeWinnerColumn
            modeLabel={threeVsThreeDisplay.label}
            sizeTag={threeVsThreeDisplay.sizeTag}
            winner={insight.threeVsThreeWinner}
            candidate={threeVsThreeLeader}
          />
          <ModeWinnerColumn
            modeLabel={sixVsSixDisplay.label}
            sizeTag={sixVsSixDisplay.sizeTag}
            winner={insight.sixVsSixWinner}
            candidate={sixVsSixLeader}
          />
        </div>
      )}

      <div className="px-4 py-2.5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Qualifying Rolls ({insight.qualifyingCount})
          </p>
          {showSharedPopover && (
            <SharedTraitPerksPopover
              perks={insight.sharedTraitPerks}
              className="text-[11px]"
            />
          )}
        </div>
        <div className="divide-y divide-border/50">
          {allCandidates.map((candidate) => (
            <RollComparisonRow
              key={candidate.rollKey}
              candidate={candidate}
              isTop={candidate.rollKey === top.rollKey}
              isThreeVsThreeWinner={
                insight.threeVsThreeWinner?.rollKey === candidate.rollKey
              }
              isSixVsSixWinner={
                insight.sixVsSixWinner?.rollKey === candidate.rollKey
              }
              isSelected={selectedRollKey === candidate.rollKey}
              onSelectRoll={onSelectRoll}
            />
          ))}
        </div>
      </div>
    </AnchorInsightCardFrame>
  );
}
