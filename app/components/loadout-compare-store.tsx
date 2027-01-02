import { type ReactNode, useState } from 'react';
import { useFetcher, useLocation, useRouteLoaderData } from 'react-router';
import {
  type CharacterCompareTrays,
  LoadoutCompareStoreContext,
} from '~/hooks/use-loadout-compare-tray';
import {
  COMPARE_LOADOUT_MERGE_FETCHER,
  type CompareLoadoutMergeResult,
  DELETED_SNAPSHOT_PARAM,
} from '~/lib/global-loadout-compare';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';
import type { loader as comparisonLoader } from '~/routes/loadout-comparison';
import type { loader as libraryLoader } from '~/routes/loadouts';
import type { loader as sessionLoadoutsLoader } from '~/routes/session-loadouts';

type CompareSource = {
  characterPath: string | undefined;
  pathname: string;
  query: string | null;
  deletedSnapshotId: string | null;
  library: Awaited<ReturnType<typeof libraryLoader>> | undefined;
  sessionSelection: Awaited<
    ReturnType<typeof sessionLoadoutsLoader>
  >['compareSelection'];
  comparison: Awaited<
    ReturnType<typeof comparisonLoader>
  >['data']['comparison'];
};

export function LoadoutCompareStore({
  characterPath,
  children,
}: {
  characterPath?: string;
  children: ReactNode;
}) {
  const { pathname, search } = useLocation();
  const library = useRouteLoaderData<typeof libraryLoader>('routes/loadouts');
  const sessionSelection =
    useRouteLoaderData<typeof sessionLoadoutsLoader>(
      'session-loadout',
    )?.compareSelection;
  const comparison = useRouteLoaderData<typeof comparisonLoader>(
    'routes/loadout-comparison',
  )?.comparison;
  const merge = useFetcher<CompareLoadoutMergeResult>({
    key: COMPARE_LOADOUT_MERGE_FETCHER,
  });
  const cleanup = merge.data?.compareCleanup;
  const [handledMerge, setHandledMerge] = useState<typeof cleanup>();
  const params = new URLSearchParams(search);
  const query = characterPath ? params.get(LOADOUT_COMPARE_PARAM) : null;
  const deletedSnapshotId =
    characterPath &&
    pathname === `${characterPath}/loadouts` &&
    params.get('toast') === 'snapshot_deleted'
      ? params.get(DELETED_SNAPSHOT_PARAM)
      : null;
  const [source, setSource] = useState<CompareSource | null>(null);
  const [trays, setTrays] = useState<CharacterCompareTrays>({});
  const [unavailableByCharacter, setUnavailableByCharacter] = useState<
    Record<string, ReadonlySet<string>>
  >({});

  if (merge.state === 'idle' && cleanup && cleanup !== handledMerge) {
    setHandledMerge(cleanup);
    const { characterPath: path, sourceIds } = cleanup;
    setUnavailableByCharacter({
      ...unavailableByCharacter,
      [path]: new Set([...(unavailableByCharacter[path] ?? []), ...sourceIds]),
    });
    const previous = trays[path];
    if (previous) {
      setTrays({
        ...trays,
        [path]: previous.filter(({ id }) => !sourceIds.includes(id)),
      });
    }
  } else if (
    source?.characterPath !== characterPath ||
    source?.pathname !== pathname ||
    source?.query !== query ||
    source?.deletedSnapshotId !== deletedSnapshotId ||
    source?.library !== library ||
    source?.sessionSelection !== sessionSelection ||
    source?.comparison !== comparison
  ) {
    setSource({
      characterPath,
      pathname,
      query,
      deletedSnapshotId,
      library,
      sessionSelection,
      comparison,
    });
    const librarySnapshots = [
      ...(library?.loadouts.items ?? []),
      ...(library?.selectedLoadouts ?? []),
    ];
    const cachedUnavailable = characterPath
      ? unavailableByCharacter[characterPath]
      : undefined;
    const restoredSnapshots = librarySnapshots.filter(
      ({ id, mergedIntoId }) => !mergedIntoId && cachedUnavailable?.has(id),
    );
    if (
      characterPath &&
      (query !== null || deletedSnapshotId || restoredSnapshots.length > 0)
    ) {
      const unavailable = new Set(cachedUnavailable);
      if (comparison) {
        for (const id of comparison.unavailableSnapshotIds) unavailable.add(id);
        for (const { snapshot } of comparison.items)
          unavailable.delete(snapshot.id);
      }
      for (const { id } of restoredSnapshots) unavailable.delete(id);
      if (deletedSnapshotId) unavailable.add(deletedSnapshotId);
      if (comparison || deletedSnapshotId || restoredSnapshots.length > 0) {
        setUnavailableByCharacter({
          ...unavailableByCharacter,
          [characterPath]: unavailable,
        });
      }
      const previous = trays[characterPath] ?? [];
      if (query !== null) {
        const names = new Map(previous.map(({ id, name }) => [id, name]));
        for (const snapshot of [
          ...librarySnapshots,
          ...(comparison?.items.map(({ snapshot }) => snapshot) ?? []),
        ]) {
          if (snapshot.name) names.set(snapshot.id, snapshot.name);
        }
        const next = (
          sessionSelection ??
          parseLoadoutSelection(query).map((id) => ({
            id,
            name: names.get(id),
          }))
        ).filter(({ id }) => !unavailable.has(id));
        setTrays({ ...trays, [characterPath]: next });
      } else if (deletedSnapshotId) {
        setTrays({
          ...trays,
          [characterPath]: previous.filter(
            ({ id }) => id !== deletedSnapshotId,
          ),
        });
      }
    }
  }

  return (
    <LoadoutCompareStoreContext.Provider value={{ trays, setTrays }}>
      {children}
    </LoadoutCompareStoreContext.Provider>
  );
}
