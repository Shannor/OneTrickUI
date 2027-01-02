import { AlertCircle } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFetcher, useLocation, useNavigate } from 'react-router';
import type {
  GetSimilarSnapshotsResponse,
  PlayerStats,
  SimilarSnapshotItem,
} from '~/api';
import { calculateCombinedStats } from '~/calculations/precision';
import { Empty } from '~/components/empty';
import { LoadingButton } from '~/components/loading-button';
import { Button } from '~/components/ui/button';
import { toast } from '~/components/ui/sonner';
import { TooltipProvider } from '~/components/ui/tooltip';
import { useClassStats } from '~/hooks/use-loadout';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import {
  SIMILAR_LOADOUT_MERGE_FETCHER,
  type SimilarLoadoutMergeResult,
} from '~/lib/global-loadout-compare';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';
import { cn } from '~/lib/utils';

import {
  SimilarLoadoutsLegend,
  SimilarLoadoutsMergeBanner,
  SimilarLoadoutsPageHeader,
} from './similar-loadouts-banners';
import { SimilarLoadoutCandidateCard } from './similar-loadouts-candidate-card';
import { SimilarLoadoutCandidateGroup } from './similar-loadouts-candidate-group';
import { SimilarLoadoutsConfirmDialog } from './similar-loadouts-confirm-dialog';
import { SimilarLoadoutSheet } from './similar-loadouts-loadout-sheet';
import { SimilarLoadoutsPrimaryHeader } from './similar-loadouts-primary-header';
import {
  buildPrimaryTargetComparison,
  isEligibleForSelectAllHigh,
} from './similar-loadouts-utils';

export interface SimilarLoadoutsViewProps {
  /**
   * Pre-loaded similar snapshots payload from `routes/loadout-similar.tsx`.
   */
  initialData?: GetSimilarSnapshotsResponse | null;
  /**
   * Optional error message from the route loader.
   */
  initialError?: string | null;
  /**
   * Whether to render the standalone page header (Title + Global Scope notice).
   */
  showPageHeader?: boolean;
  userId?: string;
  characterId?: string;
  /**
   * Enables revised similarity diff badges and the Review & Confirm merge modal.
   */
  similarityV2Enabled?: boolean;
  mergedBuildReviewEnabled?: boolean;
}

const EMPTY_ITEMS: SimilarSnapshotItem[] = [];
const EMPTY_STATS: Record<string, PlayerStats> = {};
const EMPTY_COUNTS: Record<string, number> = {};
const EMPTY_SELECTED_IDS: string[] = [];

export function SimilarLoadoutsView({
  initialData,
  initialError,
  showPageHeader = true,
  userId,
  characterId,
  similarityV2Enabled = false,
  mergedBuildReviewEnabled = false,
}: SimilarLoadoutsViewProps) {
  const requiresConfirmation = similarityV2Enabled || mergedBuildReviewEnabled;
  const tray = useLoadoutCompareTray();
  const fetcher = useFetcher<SimilarLoadoutMergeResult>({
    key: tray ? SIMILAR_LOADOUT_MERGE_FETCHER : undefined,
  });
  const navigate = useNavigate();
  const location = useLocation();

  const target = initialData?.target ?? null;
  const items = initialData?.items ?? EMPTY_ITEMS;
  const statsMap = initialData?.stats ?? EMPTY_STATS;
  const countMap = initialData?.count ?? EMPTY_COUNTS;

  const [selection, setSelection] = useState<{
    source: GetSimilarSnapshotsResponse | null | undefined;
    acknowledgedMergeData: { ok: boolean; error?: string } | undefined;
    ids: string[];
  }>({
    source: initialData,
    acknowledgedMergeData: undefined,
    ids: [],
  });
  const [submittedTargetId, setSubmittedTargetId] = useState<string | null>(
    null,
  );
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    acknowledgedMergeData: { ok: boolean; error?: string } | undefined;
  }>({ open: false, acknowledgedMergeData: undefined });
  const [acknowledgedErrorData, setAcknowledgedErrorData] = useState<
    { ok: boolean; error?: string } | undefined
  >(undefined);
  const [viewedSnapshotId, setViewedSnapshotId] = useState<string | null>(null);
  const previousState = useRef(fetcher.state);
  const mergeContextRef = useRef<{
    mergedAll: boolean;
    redirectPath: string | null;
  }>({ mergedAll: false, redirectPath: null });

  const isMerging = fetcher.state !== 'idle';

  const isStaleSelection =
    selection.source !== initialData ||
    (fetcher.state === 'idle' &&
      fetcher.data?.ok === true &&
      selection.acknowledgedMergeData !== fetcher.data);

  const selectedIds = isStaleSelection ? EMPTY_SELECTED_IDS : selection.ids;
  const confirmOpen =
    confirmState.open &&
    !(
      fetcher.state === 'idle' &&
      fetcher.data?.ok === true &&
      confirmState.acknowledgedMergeData !== fetcher.data
    );

  const setConfirmOpen = (open: boolean) => {
    setConfirmState({ open, acknowledgedMergeData: fetcher.data });
  };

  useEffect(() => {
    const state = fetcher.state;
    const data = fetcher.data;
    const completed = previousState.current !== 'idle' && state === 'idle';
    previousState.current = state;
    if (!completed || !data?.ok) return;

    toast.success('Loadouts merged successfully');
    const { mergedAll, redirectPath } = mergeContextRef.current;
    if (mergedAll && redirectPath) {
      navigate(redirectPath);
      return;
    }

    const cleanup = data.compareCleanup;
    if (!cleanup || cleanup.characterPath !== tray?.characterPath) return;
    const params = new URLSearchParams(location.search);
    const selected = parseLoadoutSelection(params.get(LOADOUT_COMPARE_PARAM));
    const remaining = selected.filter((id) => !cleanup.sourceIds.includes(id));
    if (remaining.length === selected.length) return;

    if (remaining.length > 0) {
      params.set(LOADOUT_COMPARE_PARAM, remaining.join(','));
    } else {
      params.delete(LOADOUT_COMPARE_PARAM);
    }
    void navigate(
      { search: params.toString(), hash: location.hash },
      { replace: true, preventScrollReset: true, state: location.state },
    );
  }, [fetcher.state, fetcher.data, location, navigate, tray?.characterPath]);

  const getLoadoutHref = useCallback(
    (candidateSnapshotId: string) => {
      if (!userId || !characterId) return undefined;
      return `/profile/${userId}/c/${characterId}/loadouts/${candidateSnapshotId}`;
    },
    [userId, characterId],
  );

  const highSimilarityItems = useMemo(
    () => items.filter((item) => item.tier === 'high'),
    [items],
  );
  const selectableHighItems = useMemo(
    () =>
      highSimilarityItems.filter((item) =>
        isEligibleForSelectAllHigh(item, similarityV2Enabled),
      ),
    [highSimilarityItems, similarityV2Enabled],
  );
  const baseSimilarityItems = useMemo(
    () => items.filter((item) => item.tier === 'base'),
    [items],
  );

  const selectedItems = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return items.filter((item) => selectedSet.has(item.snapshot.id));
  }, [items, selectedIds]);

  const viewedSnapshot = useMemo(
    () =>
      viewedSnapshotId
        ? (items.find((item) => item.snapshot.id === viewedSnapshotId)
            ?.snapshot ?? null)
        : null,
    [items, viewedSnapshotId],
  );

  const allHighSelected = useMemo(() => {
    if (selectableHighItems.length === 0) return false;
    return selectableHighItems.every((item) =>
      selectedIds.includes(item.snapshot.id),
    );
  }, [selectableHighItems, selectedIds]);

  const targetClassStats = useClassStats(target ?? undefined);
  const targetComparison = useMemo(
    () => (target ? buildPrimaryTargetComparison(target) : null),
    [target],
  );

  const targetIndividualStats = useMemo(() => {
    if (!target) {
      return { matches: 0, winRateRatio: 0, winPercentage: 0, kd: 0 };
    }
    return calculateCombinedStats(target.id, [], statsMap, countMap);
  }, [target, statsMap, countMap]);

  const combinedStats = useMemo(() => {
    if (!target) {
      return { matches: 0, winRateRatio: 0, winPercentage: 0, kd: 0 };
    }
    return calculateCombinedStats(target.id, selectedIds, statsMap, countMap);
  }, [target, selectedIds, statsMap, countMap]);

  const updateSelectedIds = (updater: (prev: string[]) => string[]) => {
    setAcknowledgedErrorData(fetcher.data);
    setSelection({
      source: initialData,
      acknowledgedMergeData: fetcher.data,
      ids: updater(selectedIds),
    });
  };

  const handleToggleCandidate = (id: string) => {
    if (isMerging) return;
    updateSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllHigh = () => {
    if (isMerging) return;
    const highIds = selectableHighItems.map((i) => i.snapshot.id);

    if (allHighSelected) {
      updateSelectedIds((prev) => prev.filter((id) => !highIds.includes(id)));
    } else {
      updateSelectedIds((prev) => Array.from(new Set([...prev, ...highIds])));
    }
  };

  const submitMerge = () => {
    if (isMerging || !target || selectedIds.length === 0) return;

    const formData = new FormData();
    formData.set('baseLoadoutId', target.id);
    // Serialize as a single field so multi-select merges avoid duplicate form keys blocked by Cloud Armor WAF.
    formData.set('sourceSnapshotIds', selectedIds.join(','));
    if (tray && characterId) formData.set('compareCharacterId', characterId);
    setSubmittedTargetId(target.id);
    mergeContextRef.current = {
      mergedAll: items.length > 0 && selectedIds.length >= items.length,
      redirectPath:
        userId && characterId
          ? `/profile/${userId}/c/${characterId}/loadouts/${target.id}`
          : null,
    };
    fetcher.submit(formData, {
      method: 'post',
      action: '/action/merge-loadout',
    });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isMerging || !target || selectedIds.length === 0) return;

    if (requiresConfirmation) {
      setAcknowledgedErrorData(fetcher.data);
      setConfirmOpen(true);
      return;
    }

    submitMerge();
  };

  const actionError =
    fetcher.state === 'idle' &&
    fetcher.data?.ok === false &&
    submittedTargetId === target?.id &&
    acknowledgedErrorData !== fetcher.data
      ? fetcher.data.error
      : undefined;

  const mergeStatusText =
    fetcher.state === 'loading'
      ? 'Refreshing updated loadout stats...'
      : `Merging ${selectedIds.length} ${selectedIds.length === 1 ? 'loadout' : 'loadouts'} and reassigning match history across all sessions...`;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex flex-col gap-4">
        {showPageHeader && <SimilarLoadoutsPageHeader />}

        {initialError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{initialError}</span>
          </div>
        )}

        {!initialError && target && targetComparison && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {isMerging && (
              <SimilarLoadoutsMergeBanner statusText={mergeStatusText} />
            )}

            <SimilarLoadoutsPrimaryHeader
              target={target}
              individualStats={targetIndividualStats}
              combinedStats={combinedStats}
              exoticArmor={targetComparison.exoticArmor}
              classStats={targetClassStats}
            />

            {items.length > 0 && (
              <SimilarLoadoutsLegend
                similarityV2Enabled={similarityV2Enabled}
              />
            )}

            <div
              className={cn(
                'flex flex-col gap-4 transition-opacity',
                isMerging && 'pointer-events-none opacity-60',
              )}
            >
              <SimilarLoadoutCandidateGroup
                testId="high-similarity-group"
                title="High Similarity"
                description={
                  similarityV2Enabled
                    ? 'Same Kinetic, Energy, active weapon traits, Exotic Armor, armor set bonuses, and Subclass Super, Aspects & Fragments'
                    : 'Same Kinetic, Energy, Subclass, and Exotic Armor'
                }
                count={highSimilarityItems.length}
                actionButton={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isMerging || selectableHighItems.length === 0}
                    onClick={handleSelectAllHigh}
                    className="min-h-10 touch-manipulation px-3.5 text-xs sm:min-h-9 sm:text-sm"
                  >
                    {allHighSelected
                      ? 'Deselect All High Similarity'
                      : 'Select All High Similarity'}
                  </Button>
                }
              >
                {highSimilarityItems.map((item) => (
                  <SimilarLoadoutCandidateCard
                    key={item.snapshot.id}
                    targetComparison={targetComparison}
                    item={item}
                    isSelected={selectedIds.includes(item.snapshot.id)}
                    isMerging={isMerging}
                    statsMap={statsMap}
                    countMap={countMap}
                    similarityV2Enabled={similarityV2Enabled}
                    loadoutHref={getLoadoutHref(item.snapshot.id)}
                    onToggleSelect={handleToggleCandidate}
                    onViewLoadout={setViewedSnapshotId}
                  />
                ))}
              </SimilarLoadoutCandidateGroup>

              <SimilarLoadoutCandidateGroup
                testId="base-similarity-group"
                title="Base Similarity"
                description={
                  similarityV2Enabled
                    ? 'Same Kinetic, Energy, and Subclass with differing Exotic Armor, weapon traits, armor set bonuses, Subclass choices, or unavailable gear data'
                    : 'Same Kinetic, Energy, and Subclass with different Exotic Armor'
                }
                count={baseSimilarityItems.length}
              >
                {baseSimilarityItems.map((item) => (
                  <SimilarLoadoutCandidateCard
                    key={item.snapshot.id}
                    targetComparison={targetComparison}
                    item={item}
                    isSelected={selectedIds.includes(item.snapshot.id)}
                    isMerging={isMerging}
                    statsMap={statsMap}
                    countMap={countMap}
                    similarityV2Enabled={similarityV2Enabled}
                    loadoutHref={getLoadoutHref(item.snapshot.id)}
                    onToggleSelect={handleToggleCandidate}
                    onViewLoadout={setViewedSnapshotId}
                  />
                ))}
              </SimilarLoadoutCandidateGroup>

              {items.length === 0 && (
                <Empty
                  variant="inline"
                  title="No Similar Loadouts"
                  description="No similar loadouts found to merge."
                />
              )}
            </div>

            {actionError && !confirmOpen && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-2.5 text-sm text-destructive"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="flex flex-row items-center justify-end gap-3 border-t pt-4">
              <LoadingButton
                type="submit"
                className="min-h-11 w-full touch-manipulation sm:min-h-10 sm:w-auto"
                disabled={selectedIds.length === 0 || isMerging}
                isLoading={isMerging}
                loadingText={
                  fetcher.state === 'loading'
                    ? 'Refreshing...'
                    : `Merging (${selectedIds.length})...`
                }
              >
                Merge Selected ({selectedIds.length})
              </LoadingButton>
            </div>

            {requiresConfirmation && (
              <SimilarLoadoutsConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                targetComparison={targetComparison}
                selectedItems={selectedItems}
                targetStats={targetIndividualStats}
                combinedStats={combinedStats}
                statsMap={statsMap}
                countMap={countMap}
                isMerging={isMerging}
                fetcherState={fetcher.state}
                similarityV2Enabled={similarityV2Enabled}
                mergedBuildReviewEnabled={mergedBuildReviewEnabled}
                errorMessage={actionError}
                onConfirm={submitMerge}
              />
            )}
            {similarityV2Enabled && (
              <SimilarLoadoutSheet
                snapshot={viewedSnapshot}
                statsMap={statsMap}
                countMap={countMap}
                loadoutHref={
                  viewedSnapshot ? getLoadoutHref(viewedSnapshot.id) : undefined
                }
                onClose={() => setViewedSnapshotId(null)}
              />
            )}
          </form>
        )}
      </div>
    </TooltipProvider>
  );
}
