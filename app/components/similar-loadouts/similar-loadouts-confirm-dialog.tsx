import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useMemo } from 'react';
import type { PlayerStats, SimilarSnapshotItem } from '~/api';
import {
  type CombinedStatsResult,
  calculateCombinedStats,
} from '~/calculations/precision';
import { LoadingButton } from '~/components/loading-button';
import { MERGED_LOADOUT_REVIEW_NOTICE } from '~/components/merge-loadout/merge-loadout-utils';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { cn } from '~/lib/utils';

import {
  type ComparisonNote,
  type PrimaryTargetComparison,
  getCandidateComparisonNotes,
} from './similar-loadouts-utils';

export interface SimilarLoadoutsConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetComparison: PrimaryTargetComparison;
  selectedItems: SimilarSnapshotItem[];
  targetStats: CombinedStatsResult;
  combinedStats: CombinedStatsResult;
  statsMap: Record<string, PlayerStats>;
  countMap: Record<string, number>;
  similarityV2Enabled: boolean;
  mergedBuildReviewEnabled?: boolean;
  isMerging: boolean;
  fetcherState: 'idle' | 'submitting' | 'loading';
  errorMessage?: string;
  onConfirm: () => void;
}

function CandidateReviewRow({
  item,
  notes,
  statsMap,
  countMap,
  similarityV2Enabled,
}: {
  item: SimilarSnapshotItem;
  notes: ComparisonNote[];
  statsMap: Record<string, PlayerStats>;
  countMap: Record<string, number>;
  similarityV2Enabled: boolean;
}) {
  const { snapshot } = item;
  const stats = calculateCombinedStats(snapshot.id, [], statsMap, countMap);

  return (
    <div
      data-testid={`confirm-candidate-${snapshot.id}`}
      className="flex flex-col gap-2 px-3.5 py-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-semibold text-foreground sm:text-base">
          {snapshot.name || 'Loadout'}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {stats.matches} Matches · {stats.winPercentage}% Win ·{' '}
          {stats.kd.toFixed(2)} K/D
        </span>
      </div>

      {notes.length === 0 ? (
        <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <CheckCircle2
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-emerald-500"
          />
          <span>
            {similarityV2Enabled
              ? 'No gear, perk, armor mod, armor set, or subclass differences'
              : 'No differences in the available comparison'}
          </span>
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {notes.map((note) => (
            <li
              key={`${note.category}-${note.label}`}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs"
            >
              <Badge
                variant="outline"
                data-note-kind={note.kind}
                className={cn(
                  'shrink-0 px-1.5 py-0 text-[11px] font-medium',
                  note.kind === 'unavailable'
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-border bg-muted/40 text-foreground',
                )}
              >
                {note.kind === 'unavailable' ? (
                  <span className="inline-flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {note.label}
                  </span>
                ) : (
                  note.label
                )}
              </Badge>
              {note.detail && (
                <span className="min-w-0 break-words text-muted-foreground">
                  {note.detail}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SimilarLoadoutsConfirmDialog({
  open,
  onOpenChange,
  targetComparison,
  selectedItems,
  targetStats,
  combinedStats,
  statsMap,
  countMap,
  similarityV2Enabled,
  mergedBuildReviewEnabled,
  isMerging,
  fetcherState,
  errorMessage,
  onConfirm,
}: SimilarLoadoutsConfirmDialogProps) {
  const reviewRows = useMemo(
    () =>
      open
        ? selectedItems.map((item) => ({
            item,
            notes: getCandidateComparisonNotes(
              item,
              targetComparison,
              similarityV2Enabled,
            ),
          }))
        : [],
    [open, selectedItems, targetComparison, similarityV2Enabled],
  );
  const hasUnavailableWarnings = useMemo(
    () =>
      reviewRows.some(({ notes }) =>
        notes.some((note) => note.kind === 'unavailable'),
      ),
    [reviewRows],
  );

  const count = selectedItems.length;
  const targetName = targetComparison.target.name || 'Loadout';

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isMerging) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        mobileSheet
        data-testid="similar-loadouts-confirm-dialog"
        className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 md:max-w-2xl"
        onInteractOutside={(e) => {
          if (isMerging) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (isMerging) e.preventDefault();
        }}
      >
        <DialogHeader className="min-w-0 shrink-0 border-b border-border/70 px-4 pb-3 pr-10 pt-3 text-left md:px-6 md:pt-6">
          <DialogTitle>Review &amp; Confirm Merge</DialogTitle>
          <DialogDescription>
            Review the primary target, each selected loadout, and any gear or
            data warnings before merging.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-3.5 md:px-6 md:py-4">
          <section
            aria-label="Primary Target"
            data-testid="confirm-primary-target"
            className="flex flex-col gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-3.5 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Badge variant="default" className="shrink-0">
                  Primary Target
                </Badge>
                <span className="min-w-0 truncate text-sm font-bold text-foreground sm:text-base">
                  {targetName}
                </span>
              </div>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {targetStats.matches} Matches · {targetStats.winPercentage}% Win
                · {targetStats.kd.toFixed(2)} K/D
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Combined after merge:{' '}
              <strong className="font-semibold tabular-nums text-foreground">
                {combinedStats.matches} Matches
              </strong>
              {' · '}
              <strong className="font-semibold tabular-nums text-foreground">
                {combinedStats.winPercentage}% Win Rate
              </strong>
              {' · '}
              <strong className="font-semibold tabular-nums text-foreground">
                {combinedStats.kd.toFixed(2)} K/D
              </strong>
            </p>
          </section>

          <section
            aria-label={`Selected loadouts to merge (${count})`}
            className="flex flex-col gap-2"
          >
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Loadouts to Merge ({count})
            </h4>
            <div className="divide-y divide-border rounded-lg border border-border bg-muted/20">
              {reviewRows.map(({ item, notes }) => (
                <CandidateReviewRow
                  key={item.snapshot.id}
                  item={item}
                  notes={notes}
                  statsMap={statsMap}
                  countMap={countMap}
                  similarityV2Enabled={similarityV2Enabled}
                />
              ))}
            </div>
          </section>

          {hasUnavailableWarnings && (
            <div
              data-testid="confirm-unavailable-warning"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                One or more selected loadouts are missing legacy socket, armor
                mod, or armor set metadata. Review carefully before merging.
              </span>
            </div>
          )}

          <div
            data-testid="confirm-merge-warning"
            className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Merging reassigns match history across all PvP modes and sessions
              into{' '}
              <strong className="font-medium text-foreground">
                {targetName}
              </strong>{' '}
              and removes the selected{' '}
              {count === 1 ? 'loadout' : `${count} loadouts`} from the active
              list.
              {mergedBuildReviewEnabled && ` ${MERGED_LOADOUT_REVIEW_NOTICE}`}
            </span>
          </div>

          {isMerging && (
            <div
              role="status"
              aria-live="polite"
              data-testid="confirm-merge-progress"
              className="flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-foreground"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
              <span>
                {fetcherState === 'loading'
                  ? 'Refreshing updated loadout stats...'
                  : `Merging ${count} ${count === 1 ? 'loadout' : 'loadouts'} into ${targetName}...`}
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              data-testid="confirm-merge-error"
              className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between gap-2.5 space-x-0 border-t border-border/70 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-6 md:pb-6 md:pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={isMerging}
            onClick={() => onOpenChange(false)}
            className="min-h-11 shrink-0 touch-manipulation gap-1.5 md:min-h-10"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back / Cancel</span>
          </Button>
          <LoadingButton
            type="button"
            disabled={isMerging || count === 0}
            isLoading={isMerging}
            loadingText={
              fetcherState === 'loading'
                ? 'Refreshing...'
                : `Merging (${count})...`
            }
            onClick={onConfirm}
            className="min-h-11 flex-1 touch-manipulation md:min-h-10 md:flex-initial"
          >
            Confirm Merge
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
