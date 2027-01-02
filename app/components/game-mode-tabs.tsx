import type { GameMode } from '~/api';
import { GAME_MODE_OPTIONS } from '~/components/game-mode-selector';
import { cn } from '~/lib/utils';

const compactModeLabels: Partial<Record<GameMode, string>> = {
  competitive: 'Comp',
  ironBanner: 'IB',
};

interface GameModeTabsProps {
  mode: GameMode;
  onModeChange: (value: GameMode) => void;
  className?: string;
}

export function GameModeTabs({
  mode,
  onModeChange,
  className,
}: GameModeTabsProps) {
  return (
    <div
      role="group"
      aria-label="Filter by game mode"
      className={cn(
        'flex min-w-0 overflow-x-auto overscroll-x-contain border-b',
        className,
      )}
    >
      {GAME_MODE_OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={mode === value}
          onClick={() => onModeChange(value)}
          className={cn(
            'min-h-11 shrink-0 grow whitespace-nowrap border-b-2 px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:grow-0 lg:px-4',
            mode === value
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {compactModeLabels[value] ? (
            <>
              <span className="lg:hidden">{compactModeLabels[value]}</span>
              <span className="hidden lg:inline">{label}</span>
            </>
          ) : (
            label
          )}
        </button>
      ))}
    </div>
  );
}
