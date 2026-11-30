import type { GameMode } from '~/api';
import {
  GAME_MODE_OPTIONS,
  GameModeSelector,
} from '~/components/game-mode-selector';
import { DateRangePicker } from '~/components/ui/date-range-picker';
import type { CustomTimeWindow, TimeWindow } from '~/lib/metrics';
import { cn } from '~/lib/utils';

export { GAME_MODE_OPTIONS };

export interface MetricsFilterBarProps {
  time: TimeWindow | CustomTimeWindow;
  onTimeChange: (value: TimeWindow | CustomTimeWindow) => void;
  gameMode: GameMode;
  onGameModeChange: (value: GameMode) => void;
  className?: string;
}

export function MetricsFilterBar({
  time,
  onTimeChange,
  gameMode,
  onGameModeChange,
  className,
}: MetricsFilterBarProps) {
  return (
    <div
      className={cn(
        'flex w-full min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3',
        className,
      )}
    >
      <DateRangePicker
        value={time}
        onValueChange={onTimeChange}
        className="w-full sm:w-auto"
      />

      <GameModeSelector
        value={gameMode}
        onValueChange={onGameModeChange}
        mobileSelectClassName="w-full sm:w-44"
      />
    </div>
  );
}
