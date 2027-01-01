import { ChevronUp, GitCompareArrows, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button } from '~/components/ui/button';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import {
  COMPARE_DOCK_ID,
  COMPARE_FROM_PARAM,
} from '~/lib/global-loadout-compare';
import { readPerformanceFilters } from '~/lib/loadout-performance';
import {
  LOADOUT_COMPARE_MODE_PARAM,
  LOADOUT_COMPARE_PARAM,
  MAX_COMPARED_LOADOUTS,
  parseGameMode,
} from '~/lib/query-params';
import { cn } from '~/lib/utils';

export function LoadoutCompareDock() {
  const tray = useLoadoutCompareTray();
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  if (!tray?.builds.length) return null;

  const { builds, characterPath, clear, toggle } = tray;
  const count = builds.length;
  const library =
    location.pathname.replace(/\/$/, '') === `${characterPath}/loadouts`;
  const originSearch = new URLSearchParams(location.search);
  const { gameMode, map, fireteam } = readPerformanceFilters(originSearch);
  const query = new URLSearchParams({
    [LOADOUT_COMPARE_PARAM]: builds.map(({ id }) => id).join(','),
    [COMPARE_FROM_PARAM]: location.pathname + location.search + location.hash,
  });
  const savedMode = library
    ? originSearch.get(LOADOUT_COMPARE_MODE_PARAM)
    : null;
  const mode = savedMode === null ? gameMode : parseGameMode(savedMode);
  if (mode !== 'allGameModes') query.set('mode', mode);
  if (map !== null) query.set('map', map);
  if (fireteam !== 'all') query.set('fireteam', fireteam);

  return (
    <section
      id={COMPARE_DOCK_ID}
      aria-label="Compare dock"
      tabIndex={-1}
      className={cn(
        'pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto w-auto max-w-4xl rounded-2xl outline-none',
        'focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <div className="pointer-events-auto mx-auto flex w-fit max-w-full flex-col gap-2 rounded-2xl border bg-background p-2 shadow-xl md:w-full md:flex-row md:items-center md:p-3">
        <ul
          id="compare-dock-builds"
          aria-label="Builds in comparison"
          className={cn(
            'min-w-0 gap-2 md:grid md:flex-1 md:grid-cols-3',
            expanded ? 'grid grid-cols-1' : 'hidden',
          )}
        >
          {Array.from({ length: MAX_COMPARED_LOADOUTS }, (_, index) => {
            const build = builds[index];
            const placeholder =
              index === MAX_COMPARED_LOADOUTS - 1
                ? '+ Optional 3rd'
                : 'Pick 1 more build';
            return (
              <li
                key={build?.id ?? `slot-${index}`}
                className={cn(
                  'min-w-0 items-center gap-1 rounded-lg border px-2 text-xs md:flex',
                  build
                    ? 'flex bg-muted/60 font-medium'
                    : 'hidden min-h-10 justify-center border-dashed text-center text-muted-foreground',
                )}
              >
                {build ? (
                  <>
                    <span className="flex-1 truncate" title={build.name}>
                      {build.name || `Build ${index + 1}`}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 md:h-10 md:w-8"
                      aria-label={`Remove ${build.name || `build ${index + 1}`}`}
                      onClick={() => toggle(build)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  placeholder
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex min-w-0 items-center gap-1 md:shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-11 gap-1 px-2 md:hidden"
            aria-expanded={expanded}
            aria-controls="compare-dock-builds"
            onClick={() => setExpanded(!expanded)}
          >
            <span aria-live="polite">
              Comparing {count}/{MAX_COMPARED_LOADOUTS}
            </span>
            <ChevronUp
              className={cn('h-3.5 w-3.5', expanded && 'rotate-180')}
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-11 px-2"
            onClick={clear}
          >
            Clear
          </Button>
          {count >= 2 ? (
            <Button asChild size="sm" className="h-11 gap-1.5 px-3">
              <Link to={`${characterPath}/loadouts/compare?${query}`}>
                <GitCompareArrows className="hidden h-4 w-4 sm:block" />
                Compare ({count}/{MAX_COMPARED_LOADOUTS})
              </Link>
            </Button>
          ) : (
            <Button type="button" disabled size="sm" className="h-11 px-3">
              Compare
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
