import { Loader2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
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
  LOADOUT_MINIMUM_GAMES_OPTIONS,
  type LoadoutSortByOption,
  buildLoadoutsFilterUrl,
  buildLoadoutsPageUrl,
  parseGameMode,
  parseMinimumGames,
  parsePositivePage,
  parseSortBy,
  sanitizeSearchParams,
} from '~/lib/query-params';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/loadouts';

const PAGE_SIZE = 10;
const DEFAULT_MINIMUM_GAMES = 5;

export type SortByOption = LoadoutSortByOption;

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
      </div>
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
        {displayLoadouts.map((snapshot) => (
          <LoadoutCard
            key={snapshot.id}
            snapshot={snapshot}
            stats={loadouts?.stats?.[snapshot.id]}
            gamesCount={loadouts?.count?.[snapshot.id] ?? 0}
            similarCount={
              isOwner ? (loadouts?.similarCounts?.[snapshot.id] ?? 0) : 0
            }
            onSimilarClick={(snap) => navigate(`${snap.id}/similar`)}
            onClick={() => navigate(`${snapshot.id}`)}
          />
        ))}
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
