import { Loader2 } from 'lucide-react';
import { useMemo } from 'react';
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  useLocation,
  useNavigate,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { isLoadoutFiltersEnabled } from '~/.server/loadout-filters';
import { getRequestLogger } from '~/.server/logger';
import { type GetSnapshotsResponse, getSnapshot, getSnapshots } from '~/api';
import { Empty } from '~/components/empty';
import { GameModeSelector } from '~/components/game-mode-selector';
import { CharacterMetricsFilterDrawer } from '~/components/gear-filters';
import { LoadoutCard } from '~/components/loadout-card';
import { LoadoutComparisonOption } from '~/components/loadout-comparison-option';
import { LoadoutLibraryEmptyState } from '~/components/loadout-library-empty-state';
import { LoadoutLibraryResultStrip } from '~/components/loadout-library-result-strip';
import { LoadoutLibrarySearch } from '~/components/loadout-library-search';
import { PaginationStepper } from '~/components/pagination-stepper';
import { ShareLinkButton } from '~/components/share-link-button';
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
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import { useNavigationState, useProfileData } from '~/hooks/use-route-loaders';
import { useSearchParamUpdater } from '~/hooks/use-search-param-updater';
import { buildGearHandoffSearch } from '~/lib/gear-filters';
import { COMPARE_DOCK_ID } from '~/lib/global-loadout-compare';
import {
  type LoadoutLibraryEmptyKind,
  type LoadoutLibraryFilters,
  buildLoadoutLibraryQuery,
  clearLoadoutLibraryFilters,
  hasLoadoutSlotFrame,
  hasLoadoutSlotFrameFacets,
  parseLoadoutLibraryFilters,
  parseLoadoutSortDirection,
  resolveLoadoutLibraryViewState,
  toLoadoutGearOptions,
  toLoadoutSlotTypeFrames,
  writeLoadoutLibraryFilters,
} from '~/lib/loadout-library-filters';
import { readPerformanceFilters } from '~/lib/loadout-performance';
import {
  LOADOUT_COMPARE_MODE_PARAM,
  LOADOUT_COMPARE_PARAM,
  LOADOUT_MINIMUM_GAMES_OPTIONS,
  MAX_COMPARED_LOADOUTS,
  buildLoadoutsFilterUrl,
  buildLoadoutsPageUrl,
  buildLoadoutsShareSearch,
  parseGameMode,
  parseLoadoutSelection,
  parseMinimumGames,
  parsePositivePage,
  parseSortBy,
  sanitizeSearchParams,
  setLoadoutListFilter,
} from '~/lib/query-params';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/loadouts';

const PAGE_SIZE = 10;
const DEFAULT_MINIMUM_GAMES = 5;
const emptyLoadouts: GetSnapshotsResponse = {
  items: [],
  count: {},
  stats: {},
  similarCounts: {},
};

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
  const compareParam = searchParams.get(LOADOUT_COMPARE_PARAM);
  const library = isLoadoutFiltersEnabled()
    ? parseLoadoutLibraryFilters(searchParams)
    : undefined;

  const { data: loadoutsData, error } = await getSnapshots({
    query: {
      userId,
      characterId,
      count: PAGE_SIZE,
      page: apiPage,
      ...(mode && mode !== 'allGameModes' ? { gameMode: mode } : {}),
      ...(library || minimumGames > 0 ? { minimumGames } : {}),
      includeStats: true,
      sortBy: sortParam,
      ...(library ? buildLoadoutLibraryQuery(library) : {}),
    },
    ...(library ? { signal: request.signal } : {}),
  }).catch((error: unknown) => ({ data: undefined, error }));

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
    if (!request.signal.aborted) {
      log.error('Failed to fetch loadouts in loader', {
        loadouts: { error, userId, characterId, page },
      });
    }
    return {
      loadouts: emptyLoadouts,
      selectedLoadouts: [],
      gameMode: mode,
      minimumGames,
      sortBy: sortParam,
      page,
      library,
      libraryError: library ? ('request' as const) : undefined,
    };
  }

  const unsupportedFrameFilters =
    library &&
    hasLoadoutSlotFrame(library.gear) &&
    !hasLoadoutSlotFrameFacets(loadoutsData?.facets);
  const items = unsupportedFrameFilters ? [] : (loadoutsData?.items ?? []);
  const visibleIds = new Set(items.map(({ id }) => id));
  const offPageIds = parseLoadoutSelection(compareParam).filter(
    (id) => !visibleIds.has(id),
  );
  const { mergedGroupCount: _mergedGroupCount, ...publicLoadoutsData } =
    loadoutsData ?? emptyLoadouts;
  const owner = offPageIds.length > 0 ? await getAuth(request) : undefined;
  const selectedLoadouts =
    owner?.id === userId
      ? (
          await Promise.all(
            offPageIds.map((snapshotId) =>
              getSnapshot({ path: { snapshotId }, signal: request.signal }),
            ),
          )
        ).flatMap(({ data }) =>
          data?.userId === userId && data.characterId === characterId
            ? [slimSnapshotForCard(data)]
            : [],
        )
      : [];

  if (compareParam === null && !unsupportedFrameFilters)
    markPublicCacheable(context);
  else optOutPublicCache(context);

  return {
    loadouts: loadoutsData
      ? {
          ...publicLoadoutsData,
          items: items.map(slimSnapshotForCard),
        }
      : emptyLoadouts,
    selectedLoadouts,
    gameMode: mode,
    minimumGames,
    sortBy: sortParam,
    page,
    library,
    libraryError: unsupportedFrameFilters
      ? ('slot-frames' as const)
      : undefined,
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

export function Loadouts({ loaderData, params }: Route.ComponentProps) {
  const {
    loadouts,
    selectedLoadouts = [],
    gameMode = 'allGameModes',
    minimumGames = DEFAULT_MINIMUM_GAMES,
    sortBy = 'created_at',
    page = 1,
    library,
    libraryError,
  } = loaderData;
  const { id: userId, characterId } = params;
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, isOwner } = useProfileData();
  const { isSameRoute: isUpdating } = useNavigationState();
  const { updateSearchParams } = useSearchParamUpdater();
  const searchParams = sanitizeSearchParams(location.search);
  const libraryEnabled = library !== undefined;
  const canUseCommittedResults = !libraryEnabled || !isUpdating;
  const facets = loadouts?.facets;
  const gearOptions = useMemo(() => toLoadoutGearOptions(facets), [facets]);
  const slotTypeFrames = useMemo(
    () => toLoadoutSlotTypeFrames(facets),
    [facets],
  );
  const compareParam = searchParams.get(LOADOUT_COMPARE_PARAM);
  const tray = useLoadoutCompareTray();
  const isSelecting = isOwner && !tray && compareParam !== null;
  const selected = isSelecting ? parseLoadoutSelection(compareParam) : [];
  const pinnedLoadouts = selectedLoadouts.filter(({ id }) =>
    selected.includes(id),
  );
  const savedCompareMode = searchParams.get(LOADOUT_COMPARE_MODE_PARAM);
  const returnSearchParams = new URLSearchParams(searchParams);
  returnSearchParams.delete('toast');
  const returnSearch = returnSearchParams.toString();
  const loadoutNavigationState = returnSearch
    ? {
        loadoutsReturnTo: `/profile/${userId}/c/${characterId}/loadouts?${returnSearch}`,
      }
    : undefined;

  function updateComparisonSearch(mutate: (params: URLSearchParams) => void) {
    if (libraryEnabled) {
      updateSearchParams(mutate);
      return;
    }

    const next = new URLSearchParams(searchParams);
    mutate(next);
    navigate(
      { search: next.toString() },
      { replace: true, preventScrollReset: true, flushSync: true },
    );
  }

  function setComparisonMode(active: boolean) {
    updateComparisonSearch((params) => {
      if (active) {
        if (!params.has(LOADOUT_COMPARE_PARAM)) {
          params.set(LOADOUT_COMPARE_PARAM, '');
        }
        return;
      }

      params.delete(LOADOUT_COMPARE_PARAM);
      params.delete(LOADOUT_COMPARE_MODE_PARAM);
      params.delete('map');
      params.delete('fireteam');
    });
  }

  function toggleSelection(snapshotId: string) {
    updateComparisonSearch((params) => {
      const comparison = params.get(LOADOUT_COMPARE_PARAM);
      if (comparison === null) return;

      const ids = parseLoadoutSelection(comparison);
      if (ids.includes(snapshotId)) {
        params.set(
          LOADOUT_COMPARE_PARAM,
          ids.filter((id) => id !== snapshotId).join(','),
        );
      } else if (ids.length < MAX_COMPARED_LOADOUTS) {
        params.set(LOADOUT_COMPARE_PARAM, [...ids, snapshotId].join(','));
      }
    });
  }

  const compareQuery = new URLSearchParams({
    [LOADOUT_COMPARE_PARAM]: selected.join(','),
    mode:
      savedCompareMode === null ? gameMode : parseGameMode(savedCompareMode),
  });
  const { map, fireteam } = readPerformanceFilters(searchParams);
  if (map !== null) compareQuery.set('map', map);
  if (fireteam !== 'all') compareQuery.set('fireteam', fireteam);

  const rawItems = loadouts?.items ?? [];
  const displayLoadouts =
    !libraryEnabled && sortBy === 'created_at'
      ? [...rawItems].sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeB - timeA;
        })
      : rawItems;

  const totalCount = libraryEnabled ? loadouts?.totalCount : undefined;
  const unfilteredTotalCount = libraryEnabled
    ? loadouts?.unfilteredTotalCount
    : undefined;
  const viewState = resolveLoadoutLibraryViewState({
    library,
    libraryError,
    gameMode,
    minimumGames,
    defaultMinimumGames: DEFAULT_MINIMUM_GAMES,
    page,
    itemCount: displayLoadouts.length,
    totalCount,
    unfilteredTotalCount,
  });
  const hasNextPage =
    totalCount === undefined
      ? rawItems.length === PAGE_SIZE
      : page * PAGE_SIZE < totalCount;

  const handleFilterChange = (
    key: 'mode' | 'minimum' | 'sortBy',
    val: string,
  ) => {
    if (libraryEnabled) {
      updateSearchParams((params) =>
        setLoadoutListFilter(params, key, val, DEFAULT_MINIMUM_GAMES),
      );
      return;
    }

    const nextUrl = buildLoadoutsFilterUrl(
      location.search,
      location.pathname,
      key,
      val,
      DEFAULT_MINIMUM_GAMES,
    );
    navigate(nextUrl, { replace: true });
  };

  function updateLibraryFilter<Key extends keyof LoadoutLibraryFilters>(
    key: Key,
    value: LoadoutLibraryFilters[Key],
  ) {
    updateSearchParams((params) => {
      const current = parseLoadoutLibraryFilters(params);
      if (current[key] === value) return;

      writeLoadoutLibraryFilters(params, { ...current, [key]: value });
      params.delete('page');
    });
  }

  function clearLibraryFilters() {
    updateSearchParams(clearLoadoutLibraryFilters);
  }

  function disableMinimumMatches() {
    handleFilterChange('minimum', '0');
  }

  const buildPageUrl = (newPage: number) =>
    buildLoadoutsPageUrl(
      location.search,
      location.pathname,
      newPage,
      DEFAULT_MINIMUM_GAMES,
      libraryEnabled,
    );

  const origin = getSiteOrigin();
  let headingTitle = 'Loadouts';
  if (isOwner) {
    headingTitle = 'My Loadouts';
  } else if (profile?.displayName) {
    headingTitle = `${profile.displayName}'s Loadouts`;
  }
  const pageTitle = `${headingTitle} | 1 Trick`;
  const pageDescription = `Explore ${profile?.displayName ?? 'Guardian'}'s loadouts with filters for mode and minimum matches on 1 Trick.`;
  const canonicalUrl = `https://d2onetrick.com${location.pathname}`;
  const shareUrl = `${origin}${location.pathname}${buildLoadoutsShareSearch(location.search, DEFAULT_MINIMUM_GAMES)}`;
  const metricsSearch = library
    ? buildGearHandoffSearch({
        mode: gameMode,
        gear: library.gear,
        breakdown: library.weaponBreakdown,
      })
    : '';
  const hasMetricsHandoffFilter = Boolean(metricsSearch);
  const metricsHref = library
    ? `/profile/${userId}/c/${characterId}/metrics${metricsSearch}`
    : '';

  return (
    <div
      className={cn(
        'flex w-full flex-col gap-4',
        isSelecting && 'pb-32 md:pb-0',
      )}
    >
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
      <div
        className={cn(
          'flex flex-row items-center justify-between gap-4 border-b pb-4',
          libraryEnabled && 'flex-wrap',
        )}
      >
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
        <div className="flex flex-wrap items-center gap-2">
          {libraryEnabled &&
            !isSelecting &&
            (hasMetricsHandoffFilter ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-9"
              >
                <Link to={metricsHref}>Analyze in Metrics</Link>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-9"
                disabled
              >
                Analyze in Metrics
              </Button>
            ))}
          {libraryEnabled && (
            <ShareLinkButton
              shareUrl={shareUrl}
              tooltip="Copy shareable Loadouts link"
              actionName="loadouts.copy_share_url"
            />
          )}
          {tray && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={tray.builds.length === 0}
              aria-controls={tray.builds.length ? COMPARE_DOCK_ID : undefined}
              onClick={() => document.getElementById(COMPARE_DOCK_ID)?.focus()}
            >
              Compare ({tray.builds.length}/{MAX_COMPARED_LOADOUTS})
            </Button>
          )}
          {isOwner && !tray && !isSelecting && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setComparisonMode(true)}
            >
              Compare
            </Button>
          )}
        </div>
      </div>
      {isSelecting && (
        <section
          aria-label="Loadouts selected for comparison"
          className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t bg-background px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-md md:static md:gap-x-4 md:border-b md:border-t-0 md:px-0 md:pb-3 md:pt-0 md:shadow-none"
        >
          <p className="text-sm font-medium" aria-live="polite">
            {selected.length === 0
              ? 'Select 2 or 3 loadouts.'
              : `${selected.length} of ${MAX_COMPARED_LOADOUTS} selected`}
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-2">
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => setComparisonMode(false)}
            >
              Cancel
            </Button>
            {selected.length >= 2 && canUseCommittedResults ? (
              <Button asChild size="sm">
                <Link to={`compare?${compareQuery}`}>Compare loadouts</Link>
              </Button>
            ) : (
              <Button type="button" disabled size="sm">
                Compare loadouts
              </Button>
            )}
          </div>
        </section>
      )}
      {pinnedLoadouts.length > 0 && (
        <section aria-label="Selected loadouts" className="grid gap-2">
          <h2 className="text-sm font-semibold">Selected loadouts</h2>
          {pinnedLoadouts.map((snapshot) => (
            <LoadoutComparisonOption
              key={snapshot.id}
              snapshot={snapshot}
              checked
              disabled={false}
              onChange={() => toggleSelection(snapshot.id)}
            />
          ))}
        </section>
      )}
      <div className="flex flex-col gap-4">
        {library && (
          <LoadoutLibrarySearch
            key={library.search}
            search={library.search}
            onSearch={(search) => updateLibraryFilter('search', search)}
          />
        )}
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
              <SelectTrigger
                id="minimum"
                className="h-11 w-full touch-manipulation text-sm md:h-10 md:max-w-[200px]"
              >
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
              <SelectTrigger
                id="sortBy"
                className="h-11 w-full touch-manipulation text-sm md:h-10 md:max-w-[200px]"
              >
                <SelectValue placeholder="Sort By" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="created_at">
                  {libraryEnabled ? 'Date created' : 'Newest'}
                </SelectItem>
                <SelectItem value="win_rate">Win Rate</SelectItem>
                <SelectItem value="kd_ratio">K/D</SelectItem>
                <SelectItem value="matches_played">Matches Played</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {library && (
            <div>
              <FormLabel htmlFor="loadouts-sort-direction">Direction</FormLabel>
              <Select
                value={library.sortDir}
                onValueChange={(value) =>
                  updateLibraryFilter(
                    'sortDir',
                    parseLoadoutSortDirection(value),
                  )
                }
              >
                <SelectTrigger
                  id="loadouts-sort-direction"
                  className="h-11 w-full touch-manipulation text-sm md:h-10"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">Descending</SelectItem>
                  <SelectItem value="asc">Ascending</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        {library && (
          <CharacterMetricsFilterDrawer
            filters={library.gear}
            options={gearOptions}
            slotTypeFrames={slotTypeFrames}
            breakdown={library.weaponBreakdown}
            countUnit="loadout"
            apply={(gear, weaponBreakdown) => {
              updateSearchParams((params) => {
                const current = parseLoadoutLibraryFilters(params);
                writeLoadoutLibraryFilters(params, {
                  ...current,
                  gear,
                  weaponBreakdown,
                });
                params.delete('page');
              });
            }}
          />
        )}
      </div>

      {viewState.showResultStrip && (
        <LoadoutLibraryResultStrip
          totalCount={totalCount}
          unfilteredTotalCount={unfilteredTotalCount}
          hasActiveFilters={viewState.hasActiveFilters}
          canShowAll={viewState.hasHiddenByMinimum}
          showActions={viewState.showStripActions}
          onClearFilters={clearLibraryFilters}
          onDisableMinimum={disableMinimumMatches}
        />
      )}

      <LoadoutsEmptyNotice
        libraryError={libraryError}
        emptyKind={viewState.emptyKind}
        firstPageHref={buildPageUrl(1)}
        minimumGames={minimumGames}
        unfilteredTotalCount={unfilteredTotalCount}
        onClearFilters={clearLibraryFilters}
        onDisableMinimum={disableMinimumMatches}
      />

      <div
        aria-busy={isUpdating}
        className={cn(
          'grid grid-cols-1 transition-opacity duration-150 xl:grid-cols-2',
          isSelecting ? 'gap-2' : 'gap-4',
          isUpdating && 'opacity-60',
        )}
      >
        {displayLoadouts.map((snapshot) => {
          const stats = loadouts?.stats?.[snapshot.id];
          const matches = loadouts?.count?.[snapshot.id] ?? 0;
          if (isSelecting) {
            const checked = selected.includes(snapshot.id);
            return (
              <LoadoutComparisonOption
                key={snapshot.id}
                snapshot={snapshot}
                matches={matches}
                kd={stats?.kd?.value}
                winRate={stats?.standing?.value}
                checked={checked}
                disabled={!checked && selected.length >= MAX_COMPARED_LOADOUTS}
                onChange={() => toggleSelection(snapshot.id)}
              />
            );
          }

          const inCompare = tray?.builds.some(({ id }) => id === snapshot.id);
          const compareFull = tray?.builds.length === MAX_COMPARED_LOADOUTS;
          const addCompareLabel = compareFull ? 'Compare full' : '+ Compare';
          return (
            <LoadoutCard
              key={snapshot.id}
              snapshot={snapshot}
              stats={stats}
              gamesCount={matches}
              className={cn(inCompare && 'border-primary')}
              footerAction={
                tray && (
                  <Button
                    type="button"
                    variant={inCompare ? 'secondary' : 'outline'}
                    size="sm"
                    className="min-h-11"
                    aria-pressed={Boolean(inCompare)}
                    disabled={
                      !inCompare && (compareFull || !canUseCommittedResults)
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      tray.toggle({ id: snapshot.id, name: snapshot.name });
                    }}
                  >
                    {inCompare
                      ? `In Compare (${tray.builds.length}/${MAX_COMPARED_LOADOUTS})`
                      : addCompareLabel}
                  </Button>
                )
              }
              compact
              similarCount={
                isOwner ? (loadouts?.similarCounts?.[snapshot.id] ?? 0) : 0
              }
              onSimilarClick={(snap) =>
                navigate(`${snap.id}/similar`, {
                  state: loadoutNavigationState,
                })
              }
              onClick={() =>
                navigate(`${snapshot.id}`, { state: loadoutNavigationState })
              }
            />
          );
        })}
      </div>

      {!libraryError && (page > 1 || hasNextPage) && (
        <PaginationStepper
          ariaLabel="Loadouts pagination"
          page={page}
          prevHref={
            canUseCommittedResults && page > 1
              ? buildPageUrl(page - 1)
              : undefined
          }
          nextHref={
            canUseCommittedResults && hasNextPage
              ? buildPageUrl(page + 1)
              : undefined
          }
        />
      )}
    </div>
  );
}

function LoadoutsEmptyNotice({
  libraryError,
  emptyKind,
  firstPageHref,
  minimumGames,
  unfilteredTotalCount,
  onClearFilters,
  onDisableMinimum,
}: {
  libraryError?: 'request' | 'slot-frames';
  emptyKind: LoadoutLibraryEmptyKind;
  firstPageHref: string;
  minimumGames: number;
  unfilteredTotalCount?: number;
  onClearFilters: () => void;
  onDisableMinimum: () => void;
}) {
  if (libraryError) {
    return (
      <Empty
        title="Unable to Load Loadouts"
        description={
          libraryError === 'slot-frames'
            ? 'Slot-specific frame filters are unavailable. Reset gear filters to see your loadouts.'
            : 'Please try again in a moment.'
        }
      />
    );
  }
  if (emptyKind === 'past_last_page') {
    return (
      <Empty
        title="No Loadouts on This Page"
        description="Return to the first page to browse matching loadouts."
      >
        <Button asChild variant="outline" className="min-h-11">
          <Link to={firstPageHref}>First page</Link>
        </Button>
      </Empty>
    );
  }
  if (emptyKind === 'none') {
    return null;
  }
  return (
    <LoadoutLibraryEmptyState
      kind={emptyKind}
      minimumGames={minimumGames}
      unfilteredTotalCount={unfilteredTotalCount}
      onClearFilters={onClearFilters}
      onDisableMinimum={onDisableMinimum}
    />
  );
}

export default Loadouts;
