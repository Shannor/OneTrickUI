import { SlidersHorizontal } from 'lucide-react';
import { useId } from 'react';
import { useSearchParams } from 'react-router';
import type { SessionLoadout, SessionMatch } from '~/api';
import { Button } from '~/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import { SESSION_LOADOUT_PARAM, SESSION_MODE_PARAM } from '~/lib/query-params';
import { getSessionMatchFilterOptions } from '~/lib/session-match-filters';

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
  const { modes, loadoutIds } = getSessionMatchFilterOptions(matches, loadouts);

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

  const mode = searchParams.get(SESSION_MODE_PARAM) ?? '';
  const loadout = searchParams.get(SESSION_LOADOUT_PARAM) ?? '';
  const selectedMode = modes.has(mode) ? mode : '';
  const selectedLoadout = loadoutIds.has(loadout) ? loadout : '';

  if (modes.size === 0 && loadoutIds.size === 0) return null;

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
        {modes.size > 0 && (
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
              {[...modes].sort().map((mode) => (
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
