import {
  type Dispatch,
  type SetStateAction,
  createContext,
  useContext,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  type ComparedBuild,
  toggleComparedBuild,
} from '~/lib/global-loadout-compare';
import { LOADOUT_COMPARE_PARAM } from '~/lib/query-params';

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

export function useCharacterCompareTray(characterPath: string) {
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
    if (query !== null) {
      const params = new URLSearchParams(location.search);
      if (next.length === 0) {
        params.delete(LOADOUT_COMPARE_PARAM);
      } else {
        params.set(LOADOUT_COMPARE_PARAM, next.map(({ id }) => id).join(','));
      }
      void navigate(
        { search: params.toString(), hash: location.hash },
        { replace: true, preventScrollReset: true, state: location.state },
      );
    }
  }

  const tray: Tray = {
    builds,
    toggle: (build) => updateBuilds(toggleComparedBuild(builds, build)),
    clear: () => updateBuilds([]),
    characterPath,
  };
  return { tray, comparePage };
}
