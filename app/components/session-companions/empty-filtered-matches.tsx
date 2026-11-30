import type { SessionCompanion } from '~/api';
import { Empty } from '~/components/empty';
import { Button } from '~/components/ui/button';
import {
  formatCompanionFilterPhrase,
  formatSelectedCompanionNames,
} from '~/lib/session-companions';
import { cn } from '~/lib/utils';

export interface EmptyFilteredMatchesProps {
  selectedCompanions: SessionCompanion[];
  excludedCompanions?: SessionCompanion[];
  onClearFilters: () => void;
  context: 'games' | 'metrics';
  className?: string;
}

function getEmptyFilterDescription(
  selectedCompanions: SessionCompanion[],
  excludedCompanions: SessionCompanion[],
  targetLabel: string,
): string {
  const hasIncluded = selectedCompanions.length > 0;
  const hasExcluded = excludedCompanions.length > 0;

  if (hasIncluded && hasExcluded) {
    return `No matches in this session matched your included and excluded teammate filters. Clear the filter to view ${targetLabel}.`;
  }

  if (hasExcluded) {
    if (excludedCompanions.length > 1) {
      return `No matches in this session excluded all selected teammates. Clear the filter to view ${targetLabel}.`;
    }
    const excludedName = formatSelectedCompanionNames(excludedCompanions);
    return `No matches in this session were played without ${excludedName}. Clear the filter to view ${targetLabel}.`;
  }

  if (selectedCompanions.length > 1) {
    return `No matches in this session included all selected teammates. Clear the filter to view ${targetLabel}.`;
  }

  return `Clear the teammate filter to view ${targetLabel} in this session.`;
}

export function EmptyFilteredMatches({
  selectedCompanions,
  excludedCompanions = [],
  onClearFilters,
  context,
  className,
}: EmptyFilteredMatchesProps) {
  const filterPhrase = formatCompanionFilterPhrase(
    selectedCompanions,
    excludedCompanions,
  );
  const targetLabel =
    context === 'metrics' ? 'metrics for all matches' : 'all matches';
  const title = filterPhrase
    ? `No Matches Found ${filterPhrase}`
    : 'No Matches Found';
  const description = getEmptyFilterDescription(
    selectedCompanions,
    excludedCompanions,
    targetLabel,
  );

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <Empty title={title} description={description} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onClearFilters}
      >
        Show All Matches
      </Button>
    </div>
  );
}
