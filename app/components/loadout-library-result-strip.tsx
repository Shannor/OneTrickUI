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
    return `Showing ${totalCount.toLocaleString('en-US')} of ${unfilteredTotalCount.toLocaleString('en-US')} ${unit}`;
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border/60 py-2">
      <p
        aria-live="polite"
        className="text-sm tabular-nums text-muted-foreground"
      >
        {formatResultSummary(totalCount, unfilteredTotalCount)}
      </p>
      {showClear && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-9"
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
          className="min-h-11 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-9"
          onClick={onDisableMinimum}
        >
          Show all loadouts (Minimum Matches: Off)
        </Button>
      )}
    </div>
  );
}
