import {
  Link,
  type ShouldRevalidateFunctionArgs,
  data,
  useSearchParams,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type LoadoutComparison as LoadoutComparisonResult,
  getLoadoutComparison,
} from '~/api';
import { LoadoutComparisonTable } from '~/components/loadout-comparison-table';
import {
  ComparisonDisclosure,
  LoadoutPerformanceComparison,
} from '~/components/loadout-performance-comparison';
import { MobileLoadoutComparison } from '~/components/mobile-loadout-comparison';
import { Button } from '~/components/ui/button';
import { slimSnapshotForComparison } from '~/hooks/use-loadout';
import {
  type PerformanceFilters,
  readPerformanceFilters,
} from '~/lib/loadout-performance';
import {
  LOADOUT_COMPARE_MODE_PARAM,
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';

import type { Route } from './+types/loadout-comparison';

const privateHeaders = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };

export const headers: Route.HeadersFunction = () => privateHeaders;

export async function loader({ params, request, context }: Route.LoaderArgs) {
  optOutPublicCache(context);
  const auth = await getAuth(request);
  if (!auth || auth.id !== params.id) {
    throw new Response('Only the profile owner can compare loadouts.', {
      status: auth ? 403 : 401,
      headers: privateHeaders,
    });
  }

  const query = new URL(request.url).searchParams;
  const selection = parseLoadoutSelection(query.get(LOADOUT_COMPARE_PARAM));
  const respond = (
    comparison: LoadoutComparisonResult | undefined,
    message?: string,
  ) => data({ comparison, selection, message }, { headers: privateHeaders });

  if (selection.length < 2) {
    return respond(undefined, 'Select two or three loadouts to compare.');
  }

  const log = getRequestLogger(context);
  log.set({
    route: 'routes/loadout-comparison',
    comparison: { selected: selection.length },
  });
  const { data: comparison, response } = await getLoadoutComparison({
    path: { userId: params.id, characterId: params.characterId },
    query: { snapshotIds: selection, includeContext: true, includeTrend: true },
    auth: auth.accessToken,
    signal: request.signal,
  });
  if (!comparison) {
    log.set({ comparison: { backendStatus: response?.status } });
    return respond(
      undefined,
      'Unable to load this comparison. Try again in a moment.',
    );
  }
  return respond({
    ...comparison,
    items: comparison.items.map((item) => ({
      ...item,
      snapshot: slimSnapshotForComparison(item.snapshot),
    })),
  });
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
    currentUrl.search !== nextUrl.search &&
    currentUrl.searchParams.get(LOADOUT_COMPARE_PARAM) ===
      nextUrl.searchParams.get(LOADOUT_COMPARE_PARAM)
  ) {
    return false;
  }
  return defaultShouldRevalidate;
}

export function LoadoutComparison({ loaderData }: Route.ComponentProps) {
  const { comparison, selection, message } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readPerformanceFilters(searchParams);
  const unavailable = new Set(comparison?.unavailableSnapshotIds);
  const remaining = selection.filter((id) => !unavailable.has(id));
  const selectionQuery = new URLSearchParams({
    [LOADOUT_COMPARE_PARAM]: remaining.join(','),
    [LOADOUT_COMPARE_MODE_PARAM]: filters.gameMode,
    minimum: '0',
  });
  if (filters.map !== null) selectionQuery.set('map', filters.map);
  if (filters.fireteam !== 'all')
    selectionQuery.set('fireteam', filters.fireteam);

  const changeFilters = ({ gameMode, map, fireteam }: PerformanceFilters) => {
    const next = new URLSearchParams({
      [LOADOUT_COMPARE_PARAM]: selection.join(','),
    });
    if (gameMode !== 'allGameModes') next.set('mode', gameMode);
    if (map !== null) next.set('map', map);
    if (fireteam !== 'all') next.set('fireteam', fireteam);
    setSearchParams(next, { preventScrollReset: true });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <title>Compare Loadouts | 1 Trick</title>
      <meta
        name="description"
        content="Compare tracked Crucible performance by loadout, map, mode, and fireteam status."
      />
      <meta name="robots" content="noindex" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-normal tracking-wide sm:text-4xl">
          Compare Loadouts
        </h1>
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`../loadouts?${selectionQuery}`}>
            {unavailable.size > 0
              ? 'Replace unavailable loadouts'
              : 'Change selection'}
          </Link>
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {unavailable.size > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {unavailable.size === 1
            ? 'One selected loadout is no longer available.'
            : `${unavailable.size} selected loadouts are no longer available.`}
        </p>
      )}
      {comparison && comparison.items.length > 0 && (
        <>
          {comparison.splits ? (
            <LoadoutPerformanceComparison
              items={comparison.items}
              splits={comparison.splits}
              trendMatches={comparison.trendMatches}
              filters={filters}
              onFilter={changeFilters}
            />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Match breakdowns are temporarily unavailable.
            </p>
          )}
          <ComparisonDisclosure title="Gear and class stats">
            <div className="lg:hidden">
              <MobileLoadoutComparison items={comparison.items} />
            </div>
            <div className="hidden lg:block">
              <LoadoutComparisonTable items={comparison.items} />
            </div>
          </ComparisonDisclosure>
        </>
      )}
    </div>
  );
}

export default LoadoutComparison;
