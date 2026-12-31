import { ArrowRight, ArrowUpDown, Globe } from 'lucide-react';
import type { CharacterSnapshot } from '~/api';
import { Button } from '~/components/ui/button';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { FormLabel } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';

import {
  LoadoutIdentitySummary,
  MergeDifferencesTable,
  MergeRoleSection,
} from './merge-loadout-summary';
import {
  type LoadoutDifferenceRow,
  MERGED_LOADOUT_REVIEW_NOTICE,
  type MergeStartingRole,
  formatLoadoutOptionSubtitle,
} from './merge-loadout-utils';

export interface MergeLoadoutSelectStepProps {
  startingSnapshot: CharacterSnapshot;
  compatibleSnapshots: CharacterSnapshot[];
  selectedOtherId: string;
  selectedOtherSnapshot: CharacterSnapshot | null;
  startingRole: MergeStartingRole;
  differences?: LoadoutDifferenceRow[];
  similarityV2Enabled: boolean;
  onSelectOther: (snapshotId: string) => void;
  mergedBuildReviewEnabled?: boolean;
  onSwapDirection: () => void;
  onReview: () => void;
  onCancel: () => void;
}

interface CompatibleLoadoutPickerProps {
  role: MergeStartingRole;
  referenceSnapshot: CharacterSnapshot;
  compatibleSnapshots: CharacterSnapshot[];
  selectedOtherId: string;
  selectedOtherSnapshot: CharacterSnapshot | null;
  onSelectOther: (snapshotId: string) => void;
}

function CompatibleLoadoutPicker({
  role,
  referenceSnapshot,
  compatibleSnapshots,
  selectedOtherId,
  selectedOtherSnapshot,
  onSelectOther,
}: CompatibleLoadoutPickerProps) {
  const isKeepSlot = role === 'keep';
  const selectId = isKeepSlot
    ? 'merge-select-keep-loadout'
    : 'merge-select-remove-loadout';
  const labelText = isKeepSlot
    ? 'Select loadout to keep as Primary'
    : 'Select loadout to merge and remove';
  const placeholderText = isKeepSlot
    ? 'Choose a compatible loadout to keep...'
    : 'Choose a compatible loadout to remove...';

  return (
    <div className="flex flex-col gap-1.5">
      <FormLabel
        htmlFor={selectId}
        className="text-xs font-medium text-muted-foreground"
      >
        {labelText}
      </FormLabel>
      <Select
        value={selectedOtherId}
        onValueChange={onSelectOther}
        disabled={compatibleSnapshots.length === 0}
      >
        <SelectTrigger
          id={selectId}
          aria-label={labelText}
          className="min-h-11 touch-manipulation text-sm sm:min-h-10"
        >
          <SelectValue placeholder={placeholderText}>
            {selectedOtherSnapshot
              ? selectedOtherSnapshot.name || 'Loadout'
              : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {compatibleSnapshots.map((snapshot) => {
            const subtitle = formatLoadoutOptionSubtitle(
              snapshot,
              referenceSnapshot,
            );
            return (
              <SelectItem key={snapshot.id} value={snapshot.id}>
                <div className="flex flex-col gap-0.5 py-0.5 text-left">
                  <span className="font-medium text-foreground">
                    {snapshot.name || 'Loadout'}
                  </span>
                  {subtitle && (
                    <span className="text-xs text-muted-foreground">
                      {subtitle}
                    </span>
                  )}
                </div>
              </SelectItem>
            );
          })}
          {compatibleSnapshots.length === 0 && (
            <SelectItem value="none" disabled>
              No compatible loadouts to merge
            </SelectItem>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

export function MergeLoadoutSelectStep({
  startingSnapshot,
  compatibleSnapshots,
  selectedOtherId,
  selectedOtherSnapshot,
  startingRole,
  differences,
  similarityV2Enabled,
  onSelectOther,
  mergedBuildReviewEnabled,
  onSwapDirection,
  onReview,
  onCancel,
}: MergeLoadoutSelectStepProps) {
  const isStartingKept = startingRole === 'keep';

  return (
    <>
      <DialogHeader className="min-w-0 shrink-0 border-b border-border/70 px-4 pb-3 pr-10 pt-2.5 text-left md:border-b-0 md:px-6 md:pb-0 md:pt-6">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Step 1 of 2
        </p>
        <DialogTitle>Merge Session Loadouts</DialogTitle>
        <DialogDescription>
          Choose which loadout to keep as your Primary Target and which
          compatible loadout to merge into it and remove.
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-4 py-3.5 md:px-6 md:py-4">
        <MergeRoleSection
          role="keep"
          subtitle="Remains active and absorbs match history"
          testId="merge-step1-keep-section"
        >
          {isStartingKept ? (
            <LoadoutIdentitySummary
              snapshot={startingSnapshot}
              variant="compact"
            />
          ) : (
            <CompatibleLoadoutPicker
              role="keep"
              referenceSnapshot={startingSnapshot}
              compatibleSnapshots={compatibleSnapshots}
              selectedOtherId={selectedOtherId}
              selectedOtherSnapshot={selectedOtherSnapshot}
              onSelectOther={onSelectOther}
            />
          )}
        </MergeRoleSection>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={compatibleSnapshots.length === 0}
            onClick={onSwapDirection}
            className="min-h-11 touch-manipulation gap-2 px-3.5 text-xs sm:min-h-9 sm:text-sm"
          >
            <ArrowUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            Swap Direction
          </Button>
          <div className="h-px flex-1 bg-border" />
        </div>

        <MergeRoleSection
          role="remove"
          subtitle="Merged into Primary and removed"
          testId="merge-step1-remove-section"
        >
          {isStartingKept ? (
            <CompatibleLoadoutPicker
              role="remove"
              referenceSnapshot={startingSnapshot}
              compatibleSnapshots={compatibleSnapshots}
              selectedOtherId={selectedOtherId}
              selectedOtherSnapshot={selectedOtherSnapshot}
              onSelectOther={onSelectOther}
            />
          ) : (
            <LoadoutIdentitySummary
              snapshot={startingSnapshot}
              variant="compact"
            />
          )}
        </MergeRoleSection>

        {differences && (
          <MergeDifferencesTable
            differences={differences}
            similarityV2Enabled={similarityV2Enabled}
          />
        )}

        <div className="flex items-start gap-2 text-xs text-muted-foreground">
          <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span>
            Global scope: match history across all sessions and PvP modes is
            reassigned to the kept loadout
            {mergedBuildReviewEnabled
              ? `. ${MERGED_LOADOUT_REVIEW_NOTICE}`
              : ' and cannot be undone.'}
          </span>
        </div>
      </div>

      <DialogFooter className="shrink-0 flex-row items-center gap-2.5 space-x-0 border-t border-border/70 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:justify-end md:gap-3 md:border-t-0 md:px-6 md:pb-6 md:pt-0">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="min-h-11 shrink-0 touch-manipulation md:min-h-10"
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={compatibleSnapshots.length === 0 || !selectedOtherId}
          onClick={onReview}
          className="min-h-11 flex-1 touch-manipulation gap-1.5 md:min-h-10 md:flex-initial"
        >
          <span>Review Merge</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Button>
      </DialogFooter>
    </>
  );
}
