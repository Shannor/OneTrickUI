import { Empty } from '~/components/empty';
import { Button } from '~/components/ui/button';

export interface CharacterMetricsWindowEmptyStateProps {
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function CharacterMetricsWindowEmptyState({
  onExpandTimeWindow,
  onExpandGameMode,
}: CharacterMetricsWindowEmptyStateProps) {
  const hasRecoveryActions = Boolean(onExpandTimeWindow || onExpandGameMode);

  return (
    <Empty
      title="No Matches in Selected Window"
      description="Try expanding your date range or switching game modes to browse gear and weapon metrics."
    >
      {hasRecoveryActions && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onExpandTimeWindow && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 sm:min-h-9"
              onClick={onExpandTimeWindow}
            >
              Expand to All Time
            </Button>
          )}
          {onExpandGameMode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 sm:min-h-9"
              onClick={onExpandGameMode}
            >
              Switch to All Modes
            </Button>
          )}
        </div>
      )}
    </Empty>
  );
}
