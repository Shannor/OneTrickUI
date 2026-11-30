import {
  Ban,
  Check,
  ChevronDown,
  ExternalLink,
  Filter,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router';
import type { CompanionInstance, SessionCompanion } from '~/api';
import { Button } from '~/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { WinLossRecord } from '~/components/win-loss-record';
import {
  type CompanionFilterMode,
  formatSelectedCompanionNames,
  formatSharedMatchCount,
  getCompanionPrimaryEmblem,
  getCompanionSessionPath,
} from '~/lib/session-companions';
import { cn, setBungieUrl } from '~/lib/utils';

export interface SessionCompanionsBarProps {
  companions: SessionCompanion[];
  totalMatches?: number;
  filteredCount?: number;
  selectedUserIds: string[];
  excludedUserIds?: string[];
  onToggleCompanion: (userId: string) => void;
  onClearFilters: () => void;
  className?: string;
}

const PILL_CONTAINER_CLASSES: Record<CompanionFilterMode, string> = {
  off: 'border-border/70 bg-muted/30 text-foreground hover:border-border',
  include:
    'border-primary bg-primary/10 text-foreground ring-1 ring-primary/40',
  exclude:
    'border-red-600/70 bg-red-500/10 text-foreground ring-1 ring-red-500/40 dark:border-red-500/70',
};

const PILL_BUTTON_INTERACTION_CLASSES: Record<CompanionFilterMode, string> = {
  off: 'hover:bg-muted/60 focus-visible:ring-primary',
  include: 'hover:bg-primary/15 focus-visible:ring-primary',
  exclude:
    'hover:bg-red-500/15 focus-visible:ring-red-600 dark:focus-visible:ring-red-400',
};

const PILL_DIVIDER_CLASSES: Record<CompanionFilterMode, string> = {
  off: 'border-border/60 hover:bg-muted/70',
  include: 'border-primary/40 hover:bg-primary/15',
  exclude: 'border-red-500/40 hover:bg-red-500/15',
};

const PILL_ARIA_PRESSED: Record<CompanionFilterMode, boolean | 'mixed'> = {
  off: false,
  include: true,
  exclude: 'mixed',
};

function getCompanionPillAriaLabel(
  companion: SessionCompanion,
  matchCountLabel: string,
  filterMode: CompanionFilterMode,
): string {
  const details = `${companion.displayName}, ${matchCountLabel}, ${companion.wins}W–${companion.losses}L`;
  if (filterMode === 'include') {
    return `Included: with ${details} — click to exclude`;
  }
  if (filterMode === 'exclude') {
    return `Excluded: without ${details} — click to clear`;
  }
  return `${details} — click to include`;
}

function resolveFilterMode(
  userId: string,
  selectedSet: Set<string>,
  excludedSet: Set<string>,
): CompanionFilterMode {
  if (selectedSet.has(userId)) {
    return 'include';
  }
  if (excludedSet.has(userId)) {
    return 'exclude';
  }
  return 'off';
}

export function SessionCompanionsBar({
  companions,
  totalMatches,
  filteredCount,
  selectedUserIds,
  excludedUserIds = [],
  onToggleCompanion,
  onClearFilters,
  className,
}: SessionCompanionsBarProps) {
  if (companions.length === 0) {
    return null;
  }

  const selectedSet = new Set(selectedUserIds);
  const excludedSet = new Set(
    excludedUserIds.filter((id) => !selectedSet.has(id)),
  );
  const selectedCompanions = companions.filter((c) =>
    selectedSet.has(c.userId),
  );
  const excludedCompanions = companions.filter((c) =>
    excludedSet.has(c.userId),
  );
  const hasActiveFilter =
    selectedCompanions.length > 0 || excludedCompanions.length > 0;
  const helperHint =
    companions.length > 1
      ? 'Click to include, click again to exclude (all filters apply)'
      : 'Click to include, click again to exclude';

  return (
    <TooltipProvider>
      <section
        aria-label="Fireteam companions"
        className={cn('flex w-full flex-col gap-2.5', className)}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:text-sm">
            <Users className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4" />
            <span>Fireteam</span>
            <span className="hidden font-normal normal-case tracking-normal text-muted-foreground/80 sm:inline">
              — {helperHint}
            </span>
          </div>
          {hasActiveFilter && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filter</span>
            </Button>
          )}
          <span className="w-full text-xs text-muted-foreground/80 sm:hidden">
            {helperHint}
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {companions.map((companion) => (
            <SessionCompanionPill
              key={companion.userId}
              companion={companion}
              totalMatches={totalMatches}
              filterMode={resolveFilterMode(
                companion.userId,
                selectedSet,
                excludedSet,
              )}
              onToggle={() => onToggleCompanion(companion.userId)}
            />
          ))}
        </div>

        {hasActiveFilter &&
          filteredCount !== undefined &&
          totalMatches !== undefined && (
            <CompanionFilterSummary
              filteredCount={filteredCount}
              totalMatches={totalMatches}
              includedCompanions={selectedCompanions}
              excludedCompanions={excludedCompanions}
            />
          )}
      </section>
    </TooltipProvider>
  );
}

function CompanionFilterSummary({
  filteredCount,
  totalMatches,
  includedCompanions,
  excludedCompanions,
}: {
  filteredCount: number;
  totalMatches: number;
  includedCompanions: SessionCompanion[];
  excludedCompanions: SessionCompanion[];
}) {
  const isExcludeOnly =
    includedCompanions.length === 0 && excludedCompanions.length > 0;

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
      <Filter
        className={cn(
          'h-3.5 w-3.5 shrink-0',
          isExcludeOnly ? 'text-red-600 dark:text-red-400' : 'text-primary',
        )}
      />
      <span>
        Showing{' '}
        <span className="font-semibold text-foreground">
          {filteredCount} of {totalMatches}
        </span>{' '}
        {totalMatches === 1 ? 'match' : 'matches'}
        {includedCompanions.length > 0 && (
          <>
            {' '}
            with{' '}
            <span className="font-semibold text-foreground">
              {formatSelectedCompanionNames(includedCompanions)}
            </span>
          </>
        )}
        {excludedCompanions.length > 0 && (
          <>
            {includedCompanions.length > 0 ? ', without ' : ' without '}
            <span className="font-semibold text-red-600 dark:text-red-400">
              {formatSelectedCompanionNames(excludedCompanions)}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

function SessionCompanionPill({
  companion,
  totalMatches,
  filterMode,
  onToggle,
}: {
  companion: SessionCompanion;
  totalMatches?: number;
  filterMode: CompanionFilterMode;
  onToggle: () => void;
}) {
  const emblemUrl = getCompanionPrimaryEmblem(companion);
  const matchCountLabel = formatSharedMatchCount(
    companion.sharedMatches,
    totalMatches,
  );
  const linkedSessions = (companion.sessions ?? []).filter((instance) =>
    Boolean(instance.sessionId && instance.characterId),
  );

  return (
    <div
      className={cn(
        'flex w-full max-w-full items-stretch overflow-hidden rounded-lg border text-xs transition-colors sm:inline-flex sm:w-auto sm:text-sm',
        PILL_CONTAINER_CLASSES[filterMode],
      )}
    >
      <button
        type="button"
        aria-label={getCompanionPillAriaLabel(
          companion,
          matchCountLabel,
          filterMode,
        )}
        aria-pressed={PILL_ARIA_PRESSED[filterMode]}
        data-filter-state={filterMode}
        onClick={onToggle}
        className={cn(
          'flex min-h-11 min-w-0 flex-1 cursor-pointer touch-manipulation items-center gap-2.5 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset sm:min-h-9 sm:flex-initial sm:gap-2 sm:py-1.5',
          PILL_BUTTON_INTERACTION_CLASSES[filterMode],
        )}
      >
        {emblemUrl && (
          <img
            src={emblemUrl}
            alt={`${companion.displayName} emblem`}
            className={cn(
              'h-6 w-6 shrink-0 rounded-sm object-cover sm:h-5 sm:w-5',
              filterMode === 'exclude' && 'opacity-65',
            )}
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-initial sm:flex-row sm:items-center sm:gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            {filterMode === 'include' && (
              <Check
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-primary"
              />
            )}
            {filterMode === 'exclude' && (
              <Ban
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400"
              />
            )}
            <span
              className={cn(
                'truncate text-sm font-semibold sm:max-w-[180px]',
                filterMode === 'exclude' &&
                  'text-red-700 line-through decoration-red-600/80 dark:text-red-300 dark:decoration-red-400/80',
              )}
            >
              {companion.displayName}
            </span>
          </span>
          <span className="flex items-center gap-1.5 text-xs tabular-nums sm:text-sm">
            <span className="shrink-0 text-muted-foreground">
              {matchCountLabel}
            </span>
            <WinLossRecord
              wins={companion.wins}
              losses={companion.losses}
              className="shrink-0"
            />
          </span>
        </span>
      </button>

      {linkedSessions.length === 1 && (
        <SingleSessionLink
          userId={companion.userId}
          displayName={companion.displayName}
          instance={linkedSessions[0]}
          filterMode={filterMode}
        />
      )}

      {linkedSessions.length > 1 && (
        <MultiSessionMenu
          userId={companion.userId}
          displayName={companion.displayName}
          sessions={linkedSessions}
          filterMode={filterMode}
        />
      )}
    </div>
  );
}

function SingleSessionLink({
  userId,
  displayName,
  instance,
  filterMode,
}: {
  userId: string;
  displayName: string;
  instance: CompanionInstance;
  filterMode: CompanionFilterMode;
}) {
  const sessionPath = getCompanionSessionPath(userId, instance);
  const classSuffix = instance.class ? ` (${instance.class})` : '';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={sessionPath}
          aria-label={`View ${displayName}'s session${classSuffix}`}
          className={cn(
            'inline-flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center border-l px-2.5 text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:min-h-9 sm:min-w-9',
            PILL_DIVIDER_CLASSES[filterMode],
          )}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-xs">
          View {displayName}&apos;s session{classSuffix}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

function MultiSessionMenu({
  userId,
  displayName,
  sessions,
  filterMode,
}: {
  userId: string;
  displayName: string;
  sessions: CompanionInstance[];
  filterMode: CompanionFilterMode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`View ${displayName}'s ${sessions.length} sessions`}
          className={cn(
            'inline-flex min-h-11 shrink-0 cursor-pointer touch-manipulation items-center gap-1 border-l px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:min-h-9',
            PILL_DIVIDER_CLASSES[filterMode],
          )}
        >
          <span>{sessions.length} sessions</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div className="mb-1.5 px-2 py-1 text-xs font-semibold text-muted-foreground">
          {displayName}&apos;s sessions
        </div>
        <div className="flex flex-col gap-1">
          {sessions.map((instance) => {
            const emblemUrl = setBungieUrl(instance.emblemUrl);
            const path = getCompanionSessionPath(userId, instance);
            return (
              <Link
                key={instance.sessionId}
                to={path}
                className="flex min-h-10 touch-manipulation items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-9"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {emblemUrl && (
                    <img
                      src={emblemUrl}
                      alt={`${instance.class ?? displayName} emblem`}
                      className="h-5 w-5 shrink-0 rounded-sm object-cover"
                    />
                  )}
                  <span className="truncate font-semibold">
                    {instance.class || 'Guardian'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                  <span>{formatSharedMatchCount(instance.sharedMatches)}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
