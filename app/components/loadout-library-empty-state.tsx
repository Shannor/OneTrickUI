import { SearchX } from 'lucide-react';
import { Empty } from '~/components/empty';
import { Button } from '~/components/ui/button';

export interface LoadoutLibraryEmptyStateProps {
  hasActiveFilters: boolean;
  minimumGames: number;
  unfilteredTotalCount?: number;
  onClearFilters: () => void;
  onDisableMinimum: () => void;
}

export function LoadoutLibraryEmptyState({
  hasActiveFilters,
  minimumGames,
  unfilteredTotalCount,
  onClearFilters,
  onDisableMinimum,
}: LoadoutLibraryEmptyStateProps) {
  const hasHiddenByMinimum =
    minimumGames > 0 && (unfilteredTotalCount ?? 0) > 0;
  const libraryIsEmpty =
    unfilteredTotalCount === 0 || (!hasActiveFilters && !hasHiddenByMinimum);

  if (libraryIsEmpty) {
    return (
      <Empty
        title="Get in the Crucible!"
        description="Play more games so your loadouts will start showing up!"
      />
    );
  }

  const showMinimumAction = minimumGames > 0;
  const minimumOnlyDescription =
    unfilteredTotalCount === 1
      ? `Your 1 loadout does not meet the ${minimumGames}-match minimum.`
      : unfilteredTotalCount !== undefined
        ? `None of your ${unfilteredTotalCount.toLocaleString('en-US')} loadouts meet the ${minimumGames}-match minimum.`
        : `None of your loadouts meet the ${minimumGames}-match minimum.`;
  const description =
    !hasActiveFilters && showMinimumAction
      ? minimumOnlyDescription
      : showMinimumAction
        ? 'Try adjusting your search or gear filters, or turn off Minimum Matches to see more loadouts.'
        : 'Try adjusting or clearing your active search, mode, or gear filters.';

  return (
    <Empty
      icon={<SearchX className="h-10 w-10" aria-hidden="true" />}
      title="No Loadouts Match Your Filters"
      description={description}
    >
      {hasActiveFilters && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={onClearFilters}
        >
          Clear filters
        </Button>
      )}
      {showMinimumAction && (
        <Button
          type="button"
          variant={hasActiveFilters ? 'ghost' : 'outline'}
          className="min-h-11"
          onClick={onDisableMinimum}
        >
          Show all loadouts (Minimum Matches: Off)
        </Button>
      )}
    </Empty>
  );
}
