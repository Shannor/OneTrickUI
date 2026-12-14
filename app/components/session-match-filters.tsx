import { SlidersHorizontal } from 'lucide-react';
import { useId } from 'react';
import { useSearchParams } from 'react-router';
import type { SessionLoadout, SessionMatch } from '~/api';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';
import { Button } from '~/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import { SESSION_LOADOUT_PARAM, SESSION_MODE_PARAM } from '~/lib/query-params';

export function SessionMatchFilters({
  matches,
  loadouts,
}: {
  matches: SessionMatch[];
  loadouts?: Record<string, SessionLoadout>;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const titleId = useId();
  const modeId = useId();
  const loadoutId = useId();
  const modes = [
    ...new Set(
      matches.map((match) => match.mode || match.activity).filter(Boolean),
    ),
  ].sort();
  const loadoutIds = new Set<string>();
  for (const { snapshotId, confidenceLevel } of matches) {
    if (
      snapshotId &&
      loadouts?.[snapshotId] &&
      hasMatchLoadoutConfidence(confidenceLevel)
    ) {
      loadoutIds.add(snapshotId);
    }
  }

  function setFilter(param: string, value: string) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(param, value);
        else next.delete(param);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  const selectClass =
    'min-h-10 max-w-full rounded-md border border-input bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  const selectedMode = searchParams.get(SESSION_MODE_PARAM) ?? '';
  const selectedLoadout = searchParams.get(SESSION_LOADOUT_PARAM) ?? '';

  if (modes.length === 0 && loadoutIds.size === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={selectedMode || selectedLoadout ? 'secondary' : 'outline'}
          size="sm"
          className="gap-1.5"
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          Filters
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby={titleId}
        collisionPadding={12}
        className="flex max-w-[calc(100vw-1.5rem)] flex-col gap-3"
      >
        <h3 id={titleId} className="text-sm font-semibold">
          Match filters
        </h3>
        {modes.length > 0 && (
          <div className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">
            <label htmlFor={modeId}>Game mode</label>
            <select
              id={modeId}
              className={selectClass}
              value={selectedMode}
              onChange={(event) =>
                setFilter(SESSION_MODE_PARAM, event.target.value)
              }
            >
              <option value="">All modes</option>
              {modes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>
        )}
        {loadoutIds.size > 0 && (
          <div className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground">
            <label htmlFor={loadoutId}>Loadout</label>
            <select
              id={loadoutId}
              className={selectClass}
              value={selectedLoadout}
              onChange={(event) =>
                setFilter(SESSION_LOADOUT_PARAM, event.target.value)
              }
            >
              <option value="">All loadouts</option>
              {[...loadoutIds].map((id) => (
                <option key={id} value={id}>
                  {loadouts?.[id]?.name || 'Snapshot'}
                </option>
              ))}
            </select>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
