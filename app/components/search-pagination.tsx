import { PaginationStepper } from '~/components/pagination-stepper';

export interface SearchPaginationProps {
  query: string;
  page: number;
  hasMore: boolean;
}

export function buildSearchPageUrl(query: string, targetPage: number): string {
  const params = new URLSearchParams();
  if (query) {
    params.set('q', query);
  }
  if (targetPage > 0) {
    params.set('page', String(targetPage));
  }
  const searchStr = params.toString();
  return searchStr ? `/search?${searchStr}` : '/search';
}

export function SearchPagination({
  query,
  page,
  hasMore,
}: SearchPaginationProps) {
  if (page === 0 && !hasMore) {
    return null;
  }

  return (
    <PaginationStepper
      ariaLabel="Search pagination"
      page={page + 1}
      prevHref={page > 0 ? buildSearchPageUrl(query, page - 1) : undefined}
      nextHref={hasMore ? buildSearchPageUrl(query, page + 1) : undefined}
    />
  );
}
