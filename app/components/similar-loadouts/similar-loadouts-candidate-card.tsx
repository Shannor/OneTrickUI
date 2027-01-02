import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import type { PlayerStats, SimilarSnapshotItem } from '~/api';
import { calculateCombinedStats } from '~/calculations/precision';
import { LoadoutCompareToggle } from '~/components/loadout-compare-toggle';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';

import { SimilarLoadoutCandidateDiffBadges } from './similar-loadouts-candidate-diff-badges';
import { SimilarLoadoutsComparePanel } from './similar-loadouts-compare-panel';
import type { PrimaryTargetComparison } from './similar-loadouts-utils';

export interface SimilarLoadoutCandidateCardProps {
  targetComparison: PrimaryTargetComparison;
  item: SimilarSnapshotItem;
  isSelected: boolean;
  isMerging: boolean;
  statsMap: Record<string, PlayerStats>;
  countMap: Record<string, number>;
  similarityV2Enabled?: boolean;
  loadoutHref?: string;
  onToggleSelect: (id: string) => void;
  onViewLoadout?: (snapshotId: string) => void;
}

export function SimilarLoadoutCandidateCard({
  targetComparison,
  item,
  isSelected,
  isMerging,
  statsMap,
  countMap,
  similarityV2Enabled = false,
  loadoutHref,
  onToggleSelect,
  onViewLoadout,
}: SimilarLoadoutCandidateCardProps) {
  const { snapshot } = item;
  const candidateStats = useMemo(
    () => calculateCombinedStats(snapshot.id, [], statsMap, countMap),
    [snapshot.id, statsMap, countMap],
  );

  return (
    <div
      data-testid={`similar-candidate-${snapshot.id}`}
      className={cn(
        'flex flex-col gap-3 rounded-lg border p-3.5 transition-colors',
        isSelected
          ? 'border-primary bg-primary/5'
          : 'border-border/70 bg-card hover:border-border',
      )}
    >
      <div className="flex flex-col gap-1">
        <div
          className={cn(
            'flex items-center justify-between',
            similarityV2Enabled ? 'gap-2' : 'flex-wrap gap-2.5',
          )}
        >
          <label
            className={cn(
              'flex min-w-0 flex-1 touch-manipulation items-center gap-3',
              similarityV2Enabled ? 'min-h-10' : 'min-h-11 py-1',
              isMerging ? 'cursor-not-allowed' : 'cursor-pointer',
            )}
          >
            <input
              type="checkbox"
              checked={isSelected}
              disabled={isMerging}
              onChange={() => onToggleSelect(snapshot.id)}
              aria-label={`Select ${snapshot.name || 'Loadout'}`}
              className="h-5 w-5 shrink-0 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                {snapshot.name || 'Loadout'}
              </span>
              {!similarityV2Enabled && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground sm:text-sm">
                  <span>{candidateStats.matches} Matches</span>
                  <span>{candidateStats.winPercentage}% Win Rate</span>
                  <span>{candidateStats.kd.toFixed(2)} K/D</span>
                </div>
              )}
            </div>
          </label>

          {onViewLoadout && similarityV2Enabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMerging}
              onClick={() => onViewLoadout(snapshot.id)}
              className="min-h-10 shrink-0 touch-manipulation gap-1.5 px-2.5 text-xs font-semibold text-orange-700 hover:bg-primary/10 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300 sm:min-h-9 sm:px-3 sm:text-sm"
            >
              <span>View Loadout</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}

          {(!onViewLoadout || !similarityV2Enabled) && loadoutHref && (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className={cn(
                'min-h-10 touch-manipulation gap-1.5 text-xs font-semibold text-orange-700 hover:bg-primary/10 hover:text-orange-800 dark:text-orange-400 dark:hover:text-orange-300 sm:min-h-9 sm:text-sm',
                similarityV2Enabled ? 'shrink-0 px-2.5 sm:px-3' : 'px-3',
                isMerging && 'pointer-events-none opacity-50',
              )}
            >
              <Link
                to={loadoutHref}
                aria-disabled={isMerging}
                tabIndex={isMerging ? -1 : undefined}
              >
                <span>View Loadout</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>

        {similarityV2Enabled && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-8 text-xs tabular-nums text-muted-foreground sm:gap-x-3 sm:text-sm">
            <span className="whitespace-nowrap">
              {candidateStats.matches}{' '}
              {candidateStats.matches === 1 ? 'Match' : 'Matches'}
            </span>
            <span aria-hidden="true" className="text-border sm:hidden">
              ·
            </span>
            <span className="whitespace-nowrap">
              {candidateStats.winPercentage}% Win
              <span className="hidden sm:inline"> Rate</span>
            </span>
            <span aria-hidden="true" className="text-border sm:hidden">
              ·
            </span>
            <span className="whitespace-nowrap">
              {candidateStats.kd.toFixed(2)} K/D
            </span>
          </div>
        )}
      </div>

      <LoadoutCompareToggle
        build={{ id: snapshot.id, name: snapshot.name }}
        disabled={isMerging}
        className="self-start"
      />

      <SimilarLoadoutCandidateDiffBadges
        item={item}
        targetComparison={targetComparison}
        similarityV2Enabled={similarityV2Enabled}
      />

      {similarityV2Enabled && (
        <SimilarLoadoutsComparePanel
          targetComparison={targetComparison}
          item={item}
        />
      )}
    </div>
  );
}
