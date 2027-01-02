import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFetcher } from 'react-router';
import type { CharacterSnapshot } from '~/api';
import { MergeLoadoutReviewStep } from '~/components/merge-loadout/merge-loadout-review-step';
import { MergeLoadoutSelectStep } from '~/components/merge-loadout/merge-loadout-select-step';
import {
  type MergeDialogStep,
  type MergeGearComparison,
  type MergeStartingRole,
  computeGearDifferences,
  computeLoadoutDifferences,
  resolveMergePair,
} from '~/components/merge-loadout/merge-loadout-utils';
import { Dialog, DialogContent } from '~/components/ui/dialog';
import { toast } from '~/components/ui/sonner';
import { areSnapshotsCompatible } from '~/hooks/use-loadout';
import { useReplaceMergedCompareSelection } from '~/hooks/use-loadout-compare-tray';
import {
  COMPARE_LOADOUT_MERGE_FETCHER,
  type CompareLoadoutMergeResult,
} from '~/lib/global-loadout-compare';

export interface MergeLoadoutDialogProps {
  baseSnapshot: CharacterSnapshot | null;
  availableSnapshots: CharacterSnapshot[];
  gearComparisons?: ReadonlyMap<string, MergeGearComparison>;
  mergedBuildReviewEnabled?: boolean;
  compareCharacterId?: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

interface MergeLoadoutDialogFormProps {
  baseSnapshot: CharacterSnapshot;
  availableSnapshots: CharacterSnapshot[];
  gearComparisons?: ReadonlyMap<string, MergeGearComparison>;
  mergedBuildReviewEnabled?: boolean;
  compareCharacterId?: string;
  onMergingChange: (merging: boolean) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

function MergeLoadoutDialogForm({
  baseSnapshot,
  availableSnapshots,
  gearComparisons,
  mergedBuildReviewEnabled,
  compareCharacterId,
  onMergingChange,
  onSuccess,
  onCancel,
}: MergeLoadoutDialogFormProps) {
  const fetcher = useFetcher<CompareLoadoutMergeResult>({
    key: compareCharacterId ? COMPARE_LOADOUT_MERGE_FETCHER : undefined,
  });
  const [step, setStep] = useState<MergeDialogStep>('select');
  const [selectedOtherId, setSelectedOtherId] = useState('');
  const [startingRole, setStartingRole] = useState<MergeStartingRole>('keep');
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  const previousState = useRef(fetcher.state);
  const replaceMergedCompareSelection = useReplaceMergedCompareSelection();

  const isMerging = fetcher.state !== 'idle';

  useEffect(() => {
    return () => {
      onMergingChange(false);
    };
  }, [onMergingChange]);

  useEffect(() => {
    if (previousState.current !== 'idle' && fetcher.state === 'idle') {
      onMergingChange(false);
      if (fetcher.data?.ok) {
        toast.success('Loadouts merged successfully');
        replaceMergedCompareSelection(fetcher.data.compareCleanup);
        onSuccess();
      }
    }
    previousState.current = fetcher.state;
  }, [
    fetcher.state,
    fetcher.data,
    onMergingChange,
    onSuccess,
    replaceMergedCompareSelection,
  ]);

  const compatibleSnapshots = useMemo(
    () =>
      availableSnapshots.filter((snapshot) =>
        areSnapshotsCompatible(baseSnapshot, snapshot),
      ),
    [availableSnapshots, baseSnapshot],
  );

  const selectedOtherSnapshot = useMemo(
    () =>
      compatibleSnapshots.find((snapshot) => snapshot.id === selectedOtherId) ??
      null,
    [compatibleSnapshots, selectedOtherId],
  );

  const { keptSnapshot, removedSnapshot } = resolveMergePair(
    baseSnapshot,
    selectedOtherSnapshot,
    startingRole,
  );

  const similarityV2Enabled = gearComparisons !== undefined;
  const differences =
    keptSnapshot && removedSnapshot
      ? computeLoadoutDifferences(
          keptSnapshot,
          removedSnapshot,
          !similarityV2Enabled,
        )
      : undefined;
  if (differences && gearComparisons && selectedOtherSnapshot) {
    differences.push(
      ...computeGearDifferences(
        gearComparisons.get(selectedOtherSnapshot.id),
        startingRole,
      ),
    );
  }

  const errorMessage =
    !isErrorDismissed && fetcher.state === 'idle' && fetcher.data?.ok === false
      ? fetcher.data.error
      : undefined;

  const handleSelectOther = (snapshotId: string) => {
    setSelectedOtherId(snapshotId);
    setIsErrorDismissed(true);
  };

  const handleSwapDirection = () => {
    setStartingRole((prev) => (prev === 'keep' ? 'remove' : 'keep'));
    setIsErrorDismissed(true);
  };

  const handleReview = () => {
    if (!selectedOtherSnapshot) return;
    setStep('review');
  };

  const handleBack = () => {
    setIsErrorDismissed(true);
    setStep('select');
  };

  const handleSubmit = () => {
    setIsErrorDismissed(false);
    onMergingChange(true);
  };

  if (step === 'review' && keptSnapshot && removedSnapshot && differences) {
    return (
      <fetcher.Form
        method="post"
        action="/action/merge-loadout"
        onSubmit={handleSubmit}
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {compareCharacterId && (
          <input
            type="hidden"
            name="compareCharacterId"
            value={compareCharacterId}
          />
        )}
        <input type="hidden" name="baseLoadoutId" value={keptSnapshot.id} />
        <input
          type="hidden"
          name="sourceSnapshotIds"
          value={removedSnapshot.id}
        />
        <MergeLoadoutReviewStep
          keptSnapshot={keptSnapshot}
          removedSnapshot={removedSnapshot}
          differences={differences}
          similarityV2Enabled={similarityV2Enabled}
          mergedBuildReviewEnabled={mergedBuildReviewEnabled}
          isMerging={isMerging}
          fetcherState={fetcher.state}
          errorMessage={errorMessage}
          onBack={handleBack}
        />
      </fetcher.Form>
    );
  }

  return (
    <MergeLoadoutSelectStep
      startingSnapshot={baseSnapshot}
      compatibleSnapshots={compatibleSnapshots}
      selectedOtherId={selectedOtherId}
      selectedOtherSnapshot={selectedOtherSnapshot}
      startingRole={startingRole}
      differences={differences}
      similarityV2Enabled={similarityV2Enabled}
      mergedBuildReviewEnabled={mergedBuildReviewEnabled}
      onSelectOther={handleSelectOther}
      onSwapDirection={handleSwapDirection}
      onReview={handleReview}
      onCancel={onCancel}
    />
  );
}

export function MergeLoadoutDialog({
  baseSnapshot,
  availableSnapshots,
  gearComparisons,
  mergedBuildReviewEnabled,
  compareCharacterId,
  isOpen,
  onOpenChange,
}: MergeLoadoutDialogProps) {
  const isMergingRef = useRef(false);
  const open = isOpen && Boolean(baseSnapshot);
  const [renderedSnapshot, setRenderedSnapshot] =
    useState<CharacterSnapshot | null>(baseSnapshot);
  const [wasOpen, setWasOpen] = useState(open);
  const [openInstance, setOpenInstance] = useState(0);

  if (baseSnapshot && baseSnapshot !== renderedSnapshot) {
    setRenderedSnapshot(baseSnapshot);
  }

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOpenInstance((count) => count + 1);
    }
  }

  const handleMergingChange = useCallback((merging: boolean) => {
    isMergingRef.current = merging;
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (isMergingRef.current && !nextOpen) return;
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  const handleSuccess = useCallback(() => {
    isMergingRef.current = false;
    onOpenChange(false);
  }, [onOpenChange]);

  const handleCancel = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  const activeSnapshot = baseSnapshot ?? renderedSnapshot;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        mobileSheet
        className="flex flex-col gap-0 overflow-hidden p-0 md:max-h-[90dvh] md:max-w-xl"
        onEscapeKeyDown={(e) => {
          if (isMergingRef.current) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (isMergingRef.current) e.preventDefault();
        }}
      >
        {activeSnapshot && (
          <MergeLoadoutDialogForm
            key={`${activeSnapshot.id}-${openInstance}`}
            baseSnapshot={activeSnapshot}
            availableSnapshots={availableSnapshots}
            gearComparisons={gearComparisons}
            mergedBuildReviewEnabled={mergedBuildReviewEnabled}
            compareCharacterId={compareCharacterId}
            onMergingChange={handleMergingChange}
            onSuccess={handleSuccess}
            onCancel={handleCancel}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
