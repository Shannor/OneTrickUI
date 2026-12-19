import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Search,
} from 'lucide-react';
import { PaginationStepper } from '~/components/pagination-stepper';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { cn } from '~/lib/utils';

import {
  DEFAULT_MAP_SORT_DIR,
  type MapFilterTab,
  type MapFilterTabOption,
  type MapSortDirection,
  type MapSortKey,
} from './map-telemetry-types';

export interface MapFilterToolbarProps {
  title: string;
  description: string;
  sortBy: MapSortKey;
  sortDir?: MapSortDirection;
  onSortChange: (sortBy: MapSortKey) => void;
  onSortDirToggle?: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filter: MapFilterTab;
  onFilterChange: (filter: MapFilterTab) => void;
  filterTabs: MapFilterTabOption[];
}

export function MapFilterToolbar({
  title,
  description,
  sortBy,
  sortDir = DEFAULT_MAP_SORT_DIR,
  onSortChange,
  onSortDirToggle,
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  filterTabs,
}: MapFilterToolbarProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-border px-4 py-4 xl:flex-row xl:items-center xl:justify-between xl:px-5">
      <div className="min-w-0">
        <h4 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
          {title}
        </h4>
        <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">
          {description}
        </p>
      </div>

      <div className="flex flex-col gap-2 xl:shrink-0 xl:flex-row xl:items-center">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full min-w-0 sm:flex-1 xl:w-44 xl:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search map..."
              aria-label="Search maps"
              className="h-11 w-full pl-8 text-base sm:text-sm xl:h-8 xl:text-xs"
            />
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0 xl:hidden">
            <div className="min-w-0 flex-1 sm:w-44 sm:flex-initial">
              <Select
                value={sortBy}
                onValueChange={(val) => onSortChange(val as MapSortKey)}
              >
                <SelectTrigger
                  aria-label="Sort maps"
                  className="h-11 w-full text-sm sm:text-xs"
                >
                  <SelectValue placeholder="Sort: Matches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="count">Sort: Matches</SelectItem>
                  <SelectItem value="kd">Sort: K/D</SelectItem>
                  <SelectItem value="winPct">Sort: Win %</SelectItem>
                  <SelectItem value="kda">Sort: Efficiency</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {onSortDirToggle && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={onSortDirToggle}
                aria-label={
                  sortDir === 'desc'
                    ? 'Sort descending, switch to ascending'
                    : 'Sort ascending, switch to descending'
                }
                aria-pressed={sortDir === 'asc'}
                title={
                  sortDir === 'desc'
                    ? 'Highest first (click for lowest first)'
                    : 'Lowest first (click for highest first)'
                }
                className="h-11 w-11 shrink-0 touch-manipulation"
              >
                {sortDir === 'desc' ? (
                  <ArrowDownWideNarrow className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowUpNarrowWide className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter maps by performance signal"
          className="hidden items-center gap-1 rounded-lg bg-muted p-1 xl:inline-flex"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(tab.key)}
                className={cn(
                  'whitespace-nowrap rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-background font-semibold text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface MapMobileFilterTabsProps {
  filter: MapFilterTab;
  onFilterChange: (filter: MapFilterTab) => void;
  filterTabs: MapFilterTabOption[];
}

export function MapMobileFilterTabs({
  filter,
  onFilterChange,
  filterTabs,
}: MapMobileFilterTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Mobile map signal filter"
      className="flex items-center gap-3 overflow-x-auto border-b border-border px-4 xl:hidden"
    >
      {filterTabs.map((tab) => {
        const active = filter === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onFilterChange(tab.key)}
            className={cn(
              'inline-flex min-h-11 shrink-0 touch-manipulation items-center whitespace-nowrap border-b-2 px-1 text-xs transition-colors',
              active
                ? 'border-b-primary font-semibold text-foreground'
                : 'border-b-transparent text-muted-foreground',
            )}
          >
            {tab.mobileLabel}
          </button>
        );
      })}
    </div>
  );
}

export interface MapPaginationFooterProps {
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function MapPaginationFooter({
  page,
  totalPages,
  pageSize,
  totalItems,
  onPageChange,
}: MapPaginationFooterProps) {
  if (totalItems <= pageSize) {
    return null;
  }

  const startIdx = (page - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalItems);

  return (
    <PaginationStepper
      ariaLabel="Map telemetry pagination"
      page={page}
      totalPages={totalPages}
      prevLabel="Prev"
      prevAriaLabel="Previous map page"
      nextAriaLabel="Next map page"
      onPrev={page > 1 ? () => onPageChange(Math.max(1, page - 1)) : undefined}
      onNext={
        page < totalPages
          ? () => onPageChange(Math.min(totalPages, page + 1))
          : undefined
      }
      compact
      summary={
        <>
          <span className="hidden sm:inline">Showing </span>
          <strong className="font-semibold text-foreground">
            {startIdx + 1}–{endIdx}
          </strong>{' '}
          of{' '}
          <strong className="font-semibold text-foreground">{totalItems}</strong>
          <span className="hidden sm:inline"> maps</span>
        </>
      }
    />
  );
}
