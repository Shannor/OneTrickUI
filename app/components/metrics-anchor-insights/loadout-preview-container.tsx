import { useState } from 'react';
import { useFetcher } from 'react-router';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import type { loader as snapshotPreviewLoader } from '~/routes/snapshot-preview';

import { LoadoutPreviewSheet } from './loadout-preview-sheet';

export interface LoadoutPreviewContainerProps {
  target: LoadoutPreviewTarget;
  loadoutBasePath: string;
  onClose: () => void;
}

export function LoadoutPreviewContainer({
  target,
  loadoutBasePath,
  onClose,
}: LoadoutPreviewContainerProps) {
  const fetcher = useFetcher<typeof snapshotPreviewLoader>();
  const [startedSnapshotId, setStartedSnapshotId] = useState<string | null>(
    null,
  );

  if (startedSnapshotId !== target.snapshotId) {
    setStartedSnapshotId(target.snapshotId);
    queueMicrotask(() => {
      fetcher.load(`/resources/snapshots/${target.snapshotId}`);
    });
  }

  const loadedSnapshot =
    fetcher.data?.snapshot?.id === target.snapshotId
      ? (fetcher.data?.snapshot ?? null)
      : null;
  const error =
    !loadedSnapshot && fetcher.state === 'idle' && fetcher.data?.error
      ? fetcher.data.error
      : null;
  const loading = !loadedSnapshot && !error;

  return (
    <LoadoutPreviewSheet
      target={target}
      snapshot={loadedSnapshot}
      loading={loading}
      error={error}
      loadoutBasePath={loadoutBasePath}
      onRetry={() => fetcher.load(`/resources/snapshots/${target.snapshotId}`)}
      onClose={onClose}
    />
  );
}
