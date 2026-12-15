import { useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router';

export type SearchParamMutator = (
  mutate: (next: URLSearchParams) => void,
) => void;

export interface SearchParamUpdater {
  searchParams: URLSearchParams;
  updateSearchParams: SearchParamMutator;
}

export function useSearchParamUpdater(): SearchParamUpdater {
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingSearchRef = useRef<{ base: string; value: string } | null>(null);

  const updateSearchParams = useCallback<SearchParamMutator>(
    (mutate) => {
      const base = searchParams.toString();
      const current =
        pendingSearchRef.current && pendingSearchRef.current.base === base
          ? pendingSearchRef.current.value
          : base;
      const next = new URLSearchParams(current);
      mutate(next);
      const nextValue = next.toString();
      if (nextValue === current) {
        return;
      }
      pendingSearchRef.current = { base, value: nextValue };
      setSearchParams(next, { replace: true, preventScrollReset: true });
    },
    [searchParams, setSearchParams],
  );

  return { searchParams, updateSearchParams };
}
