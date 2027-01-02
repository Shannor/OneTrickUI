import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

export type SearchParamMutator = (
  mutate: (next: URLSearchParams) => void,
  hash?: string,
) => void;

export interface SearchParamUpdater {
  searchParams: URLSearchParams;
  updateSearchParams: SearchParamMutator;
}

export function useSearchParamUpdater(): SearchParamUpdater {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const searchKey = searchParams.toString();
  const pendingSearchRef = useRef<{ base: string; value: string } | null>(
    null,
  );

  useEffect(() => {
    pendingSearchRef.current = null;
  }, [location.key, searchKey]);

  const updateSearchParams = useCallback<SearchParamMutator>(
    (mutate, hash) => {
      const current =
        pendingSearchRef.current &&
        pendingSearchRef.current.base === searchKey
          ? pendingSearchRef.current.value
          : searchKey;
      const next = new URLSearchParams(current);
      mutate(next);
      const nextValue = next.toString();
      if (nextValue === current) {
        return;
      }
      pendingSearchRef.current = { base: searchKey, value: nextValue };
      void navigate(
        { search: nextValue, hash },
        { replace: true, preventScrollReset: true, state: location.state },
      );
    },
    [location.state, navigate, searchKey],
  );

  return { searchParams, updateSearchParams };
}
