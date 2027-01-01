import { type ReactNode, useState } from 'react';
import { useLocation, useRouteLoaderData } from 'react-router';
import {
  type CharacterCompareTrays,
  LoadoutCompareStoreContext,
} from '~/hooks/use-loadout-compare-tray';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';
import type { loader as comparisonLoader } from '~/routes/loadout-comparison';
import type { loader as libraryLoader } from '~/routes/loadouts';

type CompareSource = {
  characterPath: string | undefined;
  pathname: string;
  query: string | null;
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
  const comparison = useRouteLoaderData<typeof comparisonLoader>(
    'routes/loadout-comparison',
  )?.comparison;
  const query = characterPath
    ? new URLSearchParams(search).get(LOADOUT_COMPARE_PARAM)
    : null;
  const [source, setSource] = useState<CompareSource | null>(null);
  const [trays, setTrays] = useState<CharacterCompareTrays>({});
  const [unavailableByCharacter, setUnavailableByCharacter] = useState<
    Record<string, ReadonlySet<string>>
  >({});

  if (
    source?.characterPath !== characterPath ||
    source?.pathname !== pathname ||
    source?.query !== query ||
    source?.comparison !== comparison
  ) {
    setSource({ characterPath, pathname, query, comparison });
    if (characterPath && query !== null) {
      const previous = trays[characterPath] ?? [];
      const unavailable = new Set(unavailableByCharacter[characterPath]);
      if (comparison) {
        for (const id of comparison.unavailableSnapshotIds) unavailable.add(id);
        for (const { snapshot } of comparison.items)
          unavailable.delete(snapshot.id);
        setUnavailableByCharacter({
          ...unavailableByCharacter,
          [characterPath]: unavailable,
        });
      }
      const names = new Map(previous.map(({ id, name }) => [id, name]));
      for (const snapshot of [
        ...(library?.loadouts.items ?? []),
        ...(library?.selectedLoadouts ?? []),
        ...(comparison?.items.map(({ snapshot }) => snapshot) ?? []),
      ]) {
        if (snapshot.name) names.set(snapshot.id, snapshot.name);
      }
      const next = parseLoadoutSelection(query)
        .filter((id) => !unavailable.has(id))
        .map((id) => ({ id, name: names.get(id) }));
      setTrays({ ...trays, [characterPath]: next });
    }
  }

  return (
    <LoadoutCompareStoreContext.Provider value={{ trays, setTrays }}>
      {children}
    </LoadoutCompareStoreContext.Provider>
  );
}
