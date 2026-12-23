import { SearchX } from 'lucide-react';
import { Empty } from '~/components/empty';
import { Button } from '~/components/ui/button';
import type { LoadoutLibraryEmptyKind } from '~/lib/loadout-library-filters';

export interface LoadoutLibraryEmptyStateProps {
  kind: Exclude<LoadoutLibraryEmptyKind, 'none' | 'past_last_page'>;
  minimumGames: number;
  unfilteredTotalCount?: number;
  onClearFilters: () => void;
  onDisableMinimum: () => void;
}

function formatEmptyDescription(
  kind: 'filtered_empty' | 'minimum_only',
  minimumGames: number,
  unfilteredTotalCount?: number,
): string {
  if (kind === 'minimum_only') {
    if (unfilteredTotalCount === 1) {
      return `Your 1 loadout does not meet the ${minimumGames}-match minimum.`;
    }
    if (unfilteredTotalCount !== undefined) {
      return `None of your ${unfilteredTotalCount.toLocaleString('en-US')} loadouts meet the ${minimumGames}-match minimum.`;
    }
    return `No loadouts meet the ${minimumGames}-match minimum.`;
  }

  if (minimumGames > 0) {
    return 'Try adjusting your search or gear filters, or turn off Minimum Matches to see more loadouts.';
  }

  return 'Try adjusting or clearing your active search, mode, or gear filters.';
}

export function LoadoutLibraryEmptyState({
  kind,
  minimumGames,
  unfilteredTotalCount,
  onClearFilters,
  onDisableMinimum,
}: LoadoutLibraryEmptyStateProps) {
  if (kind === 'empty_library') {
    return (
      <Empty
        title="Get in the Crucible!"
        description="Play more games so your loadouts will start showing up!"
      />
    );
  }

  const showClearAction = kind === 'filtered_empty';
  const showMinimumAction = minimumGames > 0;

  return (
    <Empty
      icon={<SearchX className="h-10 w-10" aria-hidden="true" />}
      title="No Loadouts Match Your Filters"
      description={formatEmptyDescription(
        kind,
        minimumGames,
        unfilteredTotalCount,
      )}
    >
      {showClearAction && (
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
          variant={showClearAction ? 'ghost' : 'outline'}
          className="min-h-11"
          onClick={onDisableMinimum}
        >
          Show all loadouts (Minimum Matches: Off)
        </Button>
      )}
    </Empty>
  );
}
