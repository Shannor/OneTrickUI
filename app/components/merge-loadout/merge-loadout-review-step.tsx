import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import type { CharacterSnapshot } from '~/api';
import { LoadingButton } from '~/components/loading-button';
import { Button } from '~/components/ui/button';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';

import {
  LoadoutIdentitySummary,
  MergeDifferencesTable,
  MergeRoleSection,
} from './merge-loadout-summary';
import {
  type LoadoutDifferenceRow,
  MERGED_LOADOUT_REVIEW_NOTICE,
  getMergeButtonLoadingText,
  getMergeProgressText,
} from './merge-loadout-utils';

export interface MergeLoadoutReviewStepProps {
  keptSnapshot: CharacterSnapshot;
  removedSnapshot: CharacterSnapshot;
  differences: LoadoutDifferenceRow[];
  similarityV2Enabled: boolean;
  mergedBuildReviewEnabled?: boolean;
  isMerging: boolean;
  fetcherState: 'idle' | 'submitting' | 'loading';
  errorMessage?: string;
  onBack: () => void;
}

export function MergeLoadoutReviewStep({
  keptSnapshot,
  removedSnapshot,
  differences,
  similarityV2Enabled,
  mergedBuildReviewEnabled,
  isMerging,
  fetcherState,
  errorMessage,
  onBack,
}: MergeLoadoutReviewStepProps) {
  const keptName = keptSnapshot.name || 'Loadout';
  const removedName = removedSnapshot.name || 'Loadout';

  return (
    <>
      <DialogHeader className="min-w-0 shrink-0 border-b border-border/70 px-4 pb-3 pr-10 pt-2.5 text-left md:border-b-0 md:px-6 md:pb-0 md:pt-6">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Step 2 of 2
        </p>
        <DialogTitle>Review & Confirm Merge</DialogTitle>
        <DialogDescription>
          Verify which loadout stays as your Primary Target and which loadout
          will be merged and removed.
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-4 py-3.5 md:px-6 md:py-4">
        <div
          data-testid="merge-direction-summary"
          className="grid min-w-0 grid-cols-1 items-center gap-2 rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-center sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:text-left"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Removed
            </p>
            <p className="truncate text-sm font-semibold text-foreground">
              {removedName}
            </p>
          </div>

          <div className="flex shrink-0 items-center justify-center text-muted-foreground">
            <ArrowDown className="h-4 w-4 sm:hidden" aria-hidden="true" />
            <ArrowRight
              className="hidden h-4 w-4 sm:block"
              aria-hidden="true"
            />
            <span className="sr-only">merges into</span>
          </div>

          <div className="min-w-0 sm:text-right">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Kept (Primary)
            </p>
            <p className="truncate text-sm font-semibold text-foreground">
              {keptName}
            </p>
          </div>
        </div>

        <MergeDifferencesTable
          differences={differences}
          similarityV2Enabled={similarityV2Enabled}
        />

        <div className="min-w-0 divide-y divide-border rounded-lg border border-border bg-muted/20">
          <MergeRoleSection
            role="keep"
            variant="row"
            subtitle="Remains active and absorbs match history"
            testId="review-kept-loadout"
          >
            <LoadoutIdentitySummary
              snapshot={keptSnapshot}
              variant="detailed"
            />
          </MergeRoleSection>

          <MergeRoleSection
            role="remove"
            variant="row"
            subtitle="Merged into Primary and removed"
            testId="review-removed-loadout"
          >
            <LoadoutIdentitySummary
              snapshot={removedSnapshot}
              variant="detailed"
            />
          </MergeRoleSection>
        </div>

        <div
          data-testid="merge-warning-callout"
          className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-foreground">
              {mergedBuildReviewEnabled
                ? 'Global merge'
                : 'Permanent global merge — cannot be undone'}
            </span>
            <span>
              All matches recorded under{' '}
              <strong className="font-medium text-foreground">
                {removedName}
              </strong>{' '}
              across every session and PvP mode will be reassigned to{' '}
              <strong className="font-medium text-foreground">
                {keptName}
              </strong>
              , and{' '}
              <strong className="font-medium text-foreground">
                {removedName}
              </strong>{' '}
              {mergedBuildReviewEnabled
                ? `will be archived. ${MERGED_LOADOUT_REVIEW_NOTICE}`
                : 'will be permanently removed.'}
            </span>
          </div>
        </div>

        {isMerging && (
          <div
            role="status"
            aria-live="polite"
            data-testid="merge-progress-banner"
            className="flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5 text-xs text-foreground"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
            <span>{getMergeProgressText(fetcherState)}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      <DialogFooter className="shrink-0 flex-row items-center gap-2.5 space-x-0 border-t border-border/70 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:justify-between md:gap-3 md:border-t-0 md:px-6 md:pb-6 md:pt-0">
        <Button
          type="button"
          variant="outline"
          disabled={isMerging}
          onClick={onBack}
          className="min-h-11 shrink-0 touch-manipulation gap-1.5 md:min-h-10"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Back</span>
        </Button>
        <LoadingButton
          type="submit"
          className="min-h-11 flex-1 touch-manipulation md:min-h-10 md:flex-initial"
          disabled={isMerging}
          isLoading={isMerging}
          loadingText={getMergeButtonLoadingText(fetcherState)}
        >
          Confirm Merge
        </LoadingButton>
      </DialogFooter>
    </>
  );
}
