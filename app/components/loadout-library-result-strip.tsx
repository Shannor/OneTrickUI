import { X } from 'lucide-react';
import { Button } from '~/components/ui/button';

export interface LoadoutLibraryResultStripProps {
  totalCount?: number;
  unfilteredTotalCount?: number;
  hasActiveFilters: boolean;
  canShowAll: boolean;
  showActions?: boolean;
  onClearFilters: () => void;
  onDisableMinimum: () => void;
}

function formatResultSummary(
  totalCount?: number,
  unfilteredTotalCount?: number,
): string {
  if (totalCount !== undefined && unfilteredTotalCount !== undefined) {
    const unit = unfilteredTotalCount === 1 ? 'loadout' : 'loadouts';
    return `${totalCount.toLocaleString('en-US')} of ${unfilteredTotalCount.toLocaleString('en-US')} ${unit}`;
  }
  if (totalCount !== undefined) {
    const unit = totalCount === 1 ? 'loadout' : 'loadouts';
    return `${totalCount.toLocaleString('en-US')} matching ${unit}`;
  }
  return 'Filtered loadouts';
}

export function LoadoutLibraryResultStrip({
  totalCount,
  unfilteredTotalCount,
  hasActiveFilters,
  canShowAll,
  showActions = true,
  onClearFilters,
  onDisableMinimum,
}: LoadoutLibraryResultStripProps) {
  const showClear = showActions && hasActiveFilters;
  const showMinimumOff = showActions && !hasActiveFilters && canShowAll;

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-1.5 lg:w-auto lg:justify-end">
      <p
        aria-live="polite"
        className="text-xs tabular-nums text-muted-foreground"
      >
        {formatResultSummary(totalCount, unfilteredTotalCount)}
      </p>
      {(showClear || showMinimumOff) && (
        <span
          aria-hidden="true"
          className="hidden text-muted-foreground lg:inline"
        >
          ·
        </span>
      )}
      {showClear && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 gap-1 px-1.5 text-xs text-muted-foreground hover:text-foreground lg:min-h-9"
          onClick={onClearFilters}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Clear filters
        </Button>
      )}
      {showMinimumOff && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 px-1.5 text-xs text-muted-foreground hover:text-foreground lg:min-h-9"
          onClick={onDisableMinimum}
        >
          Show all (min 0)
        </Button>
      )}
    </div>
  );
}
