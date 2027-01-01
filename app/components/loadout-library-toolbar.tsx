import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { GameMode } from '~/api';
import { GAME_MODE_OPTIONS } from '~/components/game-mode-selector';
import { LoadoutLibrarySearch } from '~/components/loadout-library-search';
import { Button } from '~/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import type { LoadoutSortDirection } from '~/lib/loadout-library-filters';
import {
  LOADOUT_MINIMUM_GAMES_OPTIONS,
  type LoadoutSortByOption,
} from '~/lib/query-params';
import { cn } from '~/lib/utils';

export const LOADOUT_TOOLBAR_GEAR_TRIGGER_CLASS =
  'col-span-4 col-start-9 row-start-2 lg:col-span-1 lg:col-start-4 lg:row-start-1';

const sortFields = {
  created_at: { label: 'Date created', short: 'Date' },
  win_rate: { label: 'Win rate', short: 'Win rate' },
  kd_ratio: { label: 'K/D', short: 'K/D' },
  matches_played: { label: 'Matches played', short: 'Games' },
} satisfies Record<LoadoutSortByOption, { label: string; short: string }>;

const sortOptions = Object.entries(sortFields).flatMap(([field, labels]) =>
  (['desc', 'asc'] as const).map((direction) => ({
    field: field as LoadoutSortByOption,
    direction,
    value: `${field}:${direction}`,
    label: `${labels.label} · ${direction === 'asc' ? 'Ascending' : 'Descending'}`,
  })),
);

const compactModeLabels: Partial<Record<GameMode, string>> = {
  competitive: 'Comp',
  ironBanner: 'IB',
};

interface LoadoutLibraryToolbarProps {
  mode: GameMode;
  onModeChange: (value: GameMode) => void;
  minimum: number;
  onMinimumChange: (value: string) => void;
  sortBy: LoadoutSortByOption;
  sortDirection: LoadoutSortDirection;
  onSortChange: (
    field: LoadoutSortByOption,
    direction: LoadoutSortDirection,
  ) => void;
  search: string;
  onSearch: (value: string) => void;
  gearFilters: ReactNode;
  resultSummary: ReactNode;
  analyzeHref?: string;
}

export function LoadoutLibraryToolbar({
  mode,
  onModeChange,
  minimum,
  onMinimumChange,
  sortBy,
  sortDirection,
  onSortChange,
  search,
  onSearch,
  gearFilters,
  resultSummary,
  analyzeHref,
}: LoadoutLibraryToolbarProps) {
  return (
    <section
      aria-label="Loadout filters"
      className="grid min-w-0 grid-cols-12 items-center gap-x-2 gap-y-2 [reading-flow:grid-rows] lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-0"
    >
      <div
        role="group"
        aria-label="Filter by game mode"
        className="col-span-12 row-start-1 flex min-w-0 overflow-x-auto overscroll-x-contain border-b lg:col-span-1"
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
      <div className="contents lg:col-span-2 lg:row-start-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] lg:items-center lg:gap-2">
        <LoadoutLibrarySearch
          key={search}
          search={search}
          onSearch={onSearch}
        />
        <Select
          value={String(minimum)}
          name="minimum"
          onValueChange={onMinimumChange}
        >
          <SelectTrigger
            aria-label="Minimum Matches"
            className="col-span-6 row-start-3 h-11 min-w-0 touch-manipulation gap-2 lg:col-span-1 lg:row-start-1 lg:h-10"
          >
            <SelectValue>
              {minimum === 0 ? 'Min off' : `Min ${minimum} games`}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {LOADOUT_MINIMUM_GAMES_OPTIONS.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option === 0 ? 'Off' : `${option} games`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={`${sortBy}:${sortDirection}`}
          onValueChange={(value) => {
            const option = sortOptions.find((option) => option.value === value);
            if (option) onSortChange(option.field, option.direction);
          }}
        >
          <SelectTrigger
            aria-label="Sort"
            className="col-span-6 row-start-3 h-11 min-w-0 touch-manipulation gap-2 lg:col-span-1 lg:row-start-1 lg:h-10"
          >
            <SelectValue>
              Sort: {sortFields[sortBy].short}{' '}
              <span aria-hidden="true">
                {sortDirection === 'asc' ? '↑' : '↓'}
              </span>
              <span className="sr-only">
                {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {gearFilters}
        {analyzeHref !== undefined && <AnalyzeLoadouts href={analyzeHref} />}
      </div>
      <div
        className={cn(
          'row-start-4 flex min-w-0 items-center lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:h-full lg:justify-end lg:border-b lg:pl-3',
          analyzeHref ? 'col-span-8' : 'col-span-12',
        )}
      >
        {resultSummary}
      </div>
    </section>
  );
}

function AnalyzeLoadouts({ href }: { href: string }) {
  if (href) {
    return (
      <Button
        asChild
        variant="outline"
        size="sm"
        className="col-span-4 col-start-9 row-start-4 h-11 lg:col-span-1 lg:col-start-5 lg:row-start-1 lg:h-10"
      >
        <Link to={href} aria-label="Analyze in Metrics">
          Analyze
        </Link>
      </Button>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-disabled="true"
            aria-label="Analyze in Metrics"
            className="hidden h-10 cursor-not-allowed text-muted-foreground lg:col-start-5 lg:row-start-1 lg:inline-flex"
          >
            Analyze
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Select a game mode or gear filter to analyze in Metrics.
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
