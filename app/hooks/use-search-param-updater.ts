import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router';

export type SearchParamMutator = (
  mutate: (next: URLSearchParams) => void,
) => void;

export interface SearchParamUpdater {
  searchParams: URLSearchParams;
  updateSearchParams: SearchParamMutator;
}

export function useSearchParamUpdater(): SearchParamUpdater {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const searchKey = searchParams.toString();
  const pendingSearchRef = useRef<{ base: string; value: string } | null>(null);

  useEffect(() => {
    pendingSearchRef.current = null;
  }, [searchKey]);

  const updateSearchParams = useCallback<SearchParamMutator>(
    (mutate) => {
      const current =
        pendingSearchRef.current && pendingSearchRef.current.base === searchKey
          ? pendingSearchRef.current.value
          : searchKey;
      const next = new URLSearchParams(current);
      mutate(next);
      const nextValue = next.toString();
      if (nextValue === current) {
        return;
      }
      pendingSearchRef.current = { base: searchKey, value: nextValue };
      setSearchParams(next, {
        replace: true,
        preventScrollReset: true,
        state: location.state,
      });
    },
    [location.state, searchKey, setSearchParams],
  );

  return { searchParams, updateSearchParams };
}
