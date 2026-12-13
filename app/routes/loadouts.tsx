import { Loader2 } from 'lucide-react';
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  useLocation,
  useNavigate,
} from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { getSnapshots } from '~/api';
import { Empty } from '~/components/empty';
import { GameModeSelector } from '~/components/game-mode-selector';
import { LoadoutCard } from '~/components/loadout-card';
import { PaginationStepper } from '~/components/pagination-stepper';
import { Button } from '~/components/ui/button';
import { FormLabel } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { slimSnapshotForCard } from '~/hooks/use-loadout';
import { useNavigationState, useProfileData } from '~/hooks/use-route-loaders';
import {
  LOADOUT_COMPARE_MODE_PARAM,
  LOADOUT_COMPARE_PARAM,
  LOADOUT_MINIMUM_GAMES_OPTIONS,
  MAX_COMPARED_LOADOUTS,
  buildLoadoutsFilterUrl,
  buildLoadoutsPageUrl,
  parseGameMode,
  parseLoadoutSelection,
  parseMinimumGames,
  parsePositivePage,
  parseSortBy,
  sanitizeSearchParams,
} from '~/lib/query-params';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/loadouts';

const PAGE_SIZE = 10;
const DEFAULT_MINIMUM_GAMES = 5;

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const url = new URL(request.url);
  const searchParams = sanitizeSearchParams(url.searchParams);
  const { id: userId, characterId } = params;
  const page = parsePositivePage(searchParams.get('page'));
  const apiPage = page - 1;
  const mode = parseGameMode(searchParams.get('mode'));
  const sortParam = parseSortBy(searchParams.get('sortBy'));
  const minimumGames = parseMinimumGames(
    searchParams.get('minimum'),
    DEFAULT_MINIMUM_GAMES,
  );

  const { data: loadoutsData, error } = await getSnapshots({
    query: {
      userId,
      characterId,
      count: PAGE_SIZE,
      page: apiPage,
      ...(mode && mode !== 'allGameModes' ? { gameMode: mode } : {}),
      ...(minimumGames > 0 ? { minimumGames } : {}),
      includeStats: true,
      sortBy: sortParam,
    },
  });

  log.set({
    route: 'routes/loadouts',
    loadouts: {
      userId,
      characterId,
      page,
      mode,
      minimumGames,
      sortBy: sortParam,
    },
  });

  if (error) {
    optOutPublicCache(context);
    log.error('Failed to fetch loadouts in loader', {
      loadouts: { error, userId, characterId, page },
    });
    return {
      loadouts: {
        items: [],
        count: {},
        stats: {},
        similarCounts: {},
      },
      gameMode: mode,
      minimumGames,
      sortBy: sortParam,
      page,
    };
  }

  markPublicCacheable(context);

  return {
    loadouts: loadoutsData
      ? {
          ...loadoutsData,
          items: (loadoutsData.items ?? []).map(slimSnapshotForCard),
        }
      : {
          items: [],
          count: {},
          stats: {},
          similarCounts: {},
        },
    gameMode: mode,
    minimumGames,
    sortBy: sortParam,
    page,
  };
}

export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (
    !formMethod &&
    currentUrl.pathname === nextUrl.pathname &&
    currentUrl.searchParams.get(LOADOUT_COMPARE_PARAM) !==
      nextUrl.searchParams.get(LOADOUT_COMPARE_PARAM)
  ) {
    const current = new URLSearchParams(currentUrl.search);
    const next = new URLSearchParams(nextUrl.search);
    current.delete(LOADOUT_COMPARE_PARAM);
    next.delete(LOADOUT_COMPARE_PARAM);
    current.delete(LOADOUT_COMPARE_MODE_PARAM);
    next.delete(LOADOUT_COMPARE_MODE_PARAM);
    if (current.toString() === next.toString()) return false;
  }
  return defaultShouldRevalidate;
}

export function Loadouts({ loaderData }: Route.ComponentProps) {
  const {
    loadouts,
    gameMode = 'allGameModes',
    minimumGames = DEFAULT_MINIMUM_GAMES,
    sortBy = 'created_at',
    page = 1,
  } = loaderData;
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, type } = useProfileData();
  const { isSameRoute: isUpdating } = useNavigationState();
  const isOwner = type === 'owner';
  const searchParams = sanitizeSearchParams(location.search);
  const compareParam = searchParams.get(LOADOUT_COMPARE_PARAM);
  const isSelecting = isOwner && compareParam !== null;
  const selected = isSelecting ? parseLoadoutSelection(compareParam) : [];
  const savedCompareMode = searchParams.get(LOADOUT_COMPARE_MODE_PARAM);

  const setSelection = (ids: string[] | null) => {
    const next = new URLSearchParams(searchParams);
    if (ids === null) {
      next.delete(LOADOUT_COMPARE_PARAM);
      next.delete(LOADOUT_COMPARE_MODE_PARAM);
    } else {
      next.set(LOADOUT_COMPARE_PARAM, ids.join(','));
    }
    navigate(
      { search: next.toString() },
      { replace: true, preventScrollReset: true, flushSync: true },
    );
  };

  const compareQuery = new URLSearchParams({
    [LOADOUT_COMPARE_PARAM]: selected.join(','),
    mode:
      savedCompareMode === null ? gameMode : parseGameMode(savedCompareMode),
  });

  const rawItems = loadouts?.items ?? [];
  const displayLoadouts =
    sortBy === 'created_at'
      ? [...rawItems].sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeB - timeA;
        })
      : rawItems;

  const hasNextPage = (loadouts?.items?.length ?? 0) === PAGE_SIZE;

  const handleFilterChange = (
    key: 'mode' | 'minimum' | 'sortBy',
    val: string,
  ) => {
    const nextUrl = buildLoadoutsFilterUrl(
      location.search,
      location.pathname,
      key,
      val,
      DEFAULT_MINIMUM_GAMES,
    );
    navigate(nextUrl, { replace: true });
  };

  const buildPageUrl = (newPage: number) =>
    buildLoadoutsPageUrl(
      location.search,
      location.pathname,
      newPage,
      DEFAULT_MINIMUM_GAMES,
    );

  const origin = getSiteOrigin();
  const headingTitle = isOwner
    ? 'My Loadouts'
    : profile?.displayName
      ? `${profile.displayName}'s Loadouts`
      : 'Loadouts';
  const pageTitle = `${headingTitle} | 1 Trick`;
  const pageDescription = `Explore ${profile?.displayName ?? 'Guardian'}'s loadouts with filters for mode and minimum matches on 1 Trick.`;
  const canonicalUrl = `https://d2onetrick.com${location.pathname}`;

  return (
    <div className="flex w-full flex-col gap-4">
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={`${origin}/og-image.png`} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={`${origin}/twitter-image.png`} />
      <link rel="canonical" href={canonicalUrl} />
      <div className="flex flex-row items-center justify-between gap-4 border-b pb-4">
        <div className="flex flex-col">
          <h1 className="scroll-m-20 text-3xl font-normal tracking-wide first:mt-0 sm:text-4xl">
            {headingTitle}
          </h1>
        </div>
        {isUpdating && (
          <span
            role="status"
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Updating…</span>
          </span>
        )}
        {isOwner && !isSelecting && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setSelection([])}
          >
            Compare
          </Button>
        )}
      </div>
      {isSelecting && (
        <section
          aria-label="Loadouts selected for comparison"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b pb-3"
        >
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {selected.length === 0
              ? 'Select 2 or 3 loadouts.'
              : `${selected.length} of ${MAX_COMPARED_LOADOUTS} selected`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              variant="ghost"
              type="button"
              onClick={() => setSelection(null)}
            >
              Cancel
            </Button>
            {selected.length >= 2 && (
              <Button asChild className="min-h-11">
                <Link to={`compare?${compareQuery}`}>Compare loadouts</Link>
              </Button>
            )}
          </div>
        </section>
      )}
      <div className="flex flex-col gap-4">
        <GameModeSelector
          value={gameMode}
          onValueChange={(val) => handleFilterChange('mode', val)}
          mobileSelectClassName="w-full"
        />

        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div>
            <FormLabel htmlFor="minimum">Minimum Matches</FormLabel>
            <Select
              value={(minimumGames ?? DEFAULT_MINIMUM_GAMES).toString()}
              name="minimum"
              onValueChange={(val) => handleFilterChange('minimum', val)}
            >
              <SelectTrigger className="h-11 w-full touch-manipulation text-sm md:h-10 md:max-w-[200px]">
                <SelectValue placeholder="Minimum Matches" />
              </SelectTrigger>
              <SelectContent>
                {LOADOUT_MINIMUM_GAMES_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option.toString()}>
                    {option === 0 ? 'Off' : option.toString()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">
              Set to 0 to view all loadouts.
            </p>
          </div>
          <div>
            <FormLabel htmlFor="sortBy">Sort By</FormLabel>
            <Select
              value={sortBy}
              name="sortBy"
              onValueChange={(val) => handleFilterChange('sortBy', val)}
            >
              <SelectTrigger className="h-11 w-full touch-manipulation text-sm md:h-10 md:max-w-[200px]">
                <SelectValue placeholder="Sort By" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="created_at">Newest</SelectItem>
                <SelectItem value="win_rate">Win Rate</SelectItem>
                <SelectItem value="kd_ratio">K/D</SelectItem>
                <SelectItem value="matches_played">Matches Played</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {displayLoadouts.length === 0 && (
        <Empty
          title="Get in the Crucible!"
          description="Play more games so your loadouts will start showing up!"
        />
      )}

      <div
        aria-busy={isUpdating}
        className={cn(
          'grid grid-cols-1 gap-4 transition-opacity duration-150',
          isUpdating && 'opacity-60',
        )}
      >
        {displayLoadouts.map((snapshot) => {
          const isSelected = selected.includes(snapshot.id);
          return (
            <div className="flex min-w-0 flex-col gap-2" key={snapshot.id}>
              {isSelecting && (
                <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 px-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="rounded border-input accent-primary"
                    checked={isSelected}
                    disabled={
                      !isSelected && selected.length >= MAX_COMPARED_LOADOUTS
                    }
                    onChange={() =>
                      setSelection(
                        isSelected
                          ? selected.filter((id) => id !== snapshot.id)
                          : [...selected, snapshot.id],
                      )
                    }
                  />
                  Include{' '}
                  <span className="sr-only">{snapshot.name || 'loadout'}</span>
                </label>
              )}
              <LoadoutCard
                snapshot={snapshot}
                stats={loadouts?.stats?.[snapshot.id]}
                gamesCount={loadouts?.count?.[snapshot.id] ?? 0}
                similarCount={
                  isOwner ? (loadouts?.similarCounts?.[snapshot.id] ?? 0) : 0
                }
                onSimilarClick={(snap) => navigate(`${snap.id}/similar`)}
                onClick={() => navigate(`${snapshot.id}`)}
                className={isSelected ? 'border-primary' : undefined}
              />
            </div>
          );
        })}
      </div>

      {(page > 1 || hasNextPage) && (
        <PaginationStepper
          ariaLabel="Loadouts pagination"
          page={page}
          prevHref={page > 1 ? buildPageUrl(page - 1) : undefined}
          nextHref={hasNextPage ? buildPageUrl(page + 1) : undefined}
        />
      )}
    </div>
  );
}

export default Loadouts;
