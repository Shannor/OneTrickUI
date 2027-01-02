import {
  type Dispatch,
  type SetStateAction,
  createContext,
  useCallback,
  useContext,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { SearchParamMutator } from '~/hooks/use-search-param-updater';
import {
  type CompareLoadoutMergeResult,
  type ComparedBuild,
  toggleComparedBuild,
} from '~/lib/global-loadout-compare';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';

type Tray = {
  builds: ComparedBuild[];
  toggle: (build: ComparedBuild) => void;
  clear: () => void;
  characterPath: string;
};

export type CharacterCompareTrays = Record<string, ComparedBuild[]>;

export const LoadoutCompareStoreContext = createContext<{
  trays: CharacterCompareTrays;
  setTrays: Dispatch<SetStateAction<CharacterCompareTrays>>;
} | null>(null);

export const LoadoutCompareTrayContext = createContext<Tray | null>(null);

export function useLoadoutCompareTray() {
  return useContext(LoadoutCompareTrayContext);
}

export function useReplaceMergedCompareSelection() {
  const location = useLocation();
  const navigate = useNavigate();
  const characterPath = useLoadoutCompareTray()?.characterPath;

  return useCallback(
    (cleanup: CompareLoadoutMergeResult['compareCleanup']) => {
      if (!cleanup || cleanup.characterPath !== characterPath) return;
      const params = new URLSearchParams(location.search);
      const selected = parseLoadoutSelection(params.get(LOADOUT_COMPARE_PARAM));
      const remaining = selected.filter(
        (id) => !cleanup.sourceIds.includes(id),
      );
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
    },
    [characterPath, location, navigate],
  );
}

export function useCharacterCompareTray(
  characterPath: string,
  updateSearchParams?: SearchParamMutator,
) {
  const location = useLocation();
  const navigate = useNavigate();
  const store = useContext(LoadoutCompareStoreContext);
  const comparePage =
    location.pathname.replace(/\/$/, '').toLowerCase() ===
    `${characterPath}/loadouts/compare`.toLowerCase();
  const query = new URLSearchParams(location.search).get(LOADOUT_COMPARE_PARAM);
  const setTrays = store?.setTrays;
  const builds = store?.trays[characterPath] ?? [];

  function updateBuilds(next: ComparedBuild[]) {
    setTrays?.((current) => ({ ...current, [characterPath]: next }));
    if (query === null) return;

    function writeSelection(params: URLSearchParams) {
      if (next.length === 0) {
        params.delete(LOADOUT_COMPARE_PARAM);
      } else {
        params.set(
          LOADOUT_COMPARE_PARAM,
          next.map(({ id }) => id).join(','),
        );
      }
    }

    if (updateSearchParams) {
      updateSearchParams(writeSelection, location.hash);
      return;
    }

    const params = new URLSearchParams(location.search);
    writeSelection(params);
    void navigate(
      { search: params.toString(), hash: location.hash },
      { replace: true, preventScrollReset: true, state: location.state },
    );
  }

  const tray: Tray = {
    builds,
    toggle: (build) => updateBuilds(toggleComparedBuild(builds, build)),
    clear: () => updateBuilds([]),
    characterPath,
  };
  return { tray, comparePage };
}
