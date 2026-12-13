import { Link, data, useNavigation, useSearchParams } from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type GameMode,
  type LoadoutComparison as LoadoutComparisonResult,
  getLoadoutComparison,
} from '~/api';
import { GameModeSelector } from '~/components/game-mode-selector';
import { LoadoutComparisonTable } from '~/components/loadout-comparison-table';
import { Button } from '~/components/ui/button';
import { slimSnapshotForComparison } from '~/hooks/use-loadout';
import {
  LOADOUT_COMPARE_MODE_PARAM,
  LOADOUT_COMPARE_PARAM,
  parseGameMode,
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
  const gameMode = parseGameMode(query.get('mode'));
  const respond = (
    comparison: LoadoutComparisonResult | undefined,
    message?: string,
  ) =>
    data(
      { comparison, selection, gameMode, message },
      { headers: privateHeaders },
    );

  if (selection.length < 2) {
    return respond(undefined, 'Select two or three loadouts to compare.');
  }

  const log = getRequestLogger(context);
  log.set({
    route: 'routes/loadout-comparison',
    comparison: { gameMode, selected: selection.length },
  });
  const { data: comparison, response } = await getLoadoutComparison({
    path: { userId: params.id, characterId: params.characterId },
    query: { snapshotIds: selection, gameMode },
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

export function LoadoutComparison({ loaderData }: Route.ComponentProps) {
  const { comparison, gameMode, selection, message } = loaderData;
  const [, setSearchParams] = useSearchParams();
  const { state } = useNavigation();
  const unavailable = new Set(comparison?.unavailableSnapshotIds);
  const remaining = selection.filter((id) => !unavailable.has(id));
  const selectionQuery = new URLSearchParams({
    [LOADOUT_COMPARE_PARAM]: remaining.join(','),
    [LOADOUT_COMPARE_MODE_PARAM]: gameMode,
    minimum: '0',
  });

  const changeMode = (mode: GameMode) => {
    setSearchParams(
      { [LOADOUT_COMPARE_PARAM]: selection.join(','), mode },
      { replace: true, preventScrollReset: true },
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <title>Compare Loadouts | 1 Trick</title>
      <meta
        name="description"
        content="Compare loadout gear and tracked Crucible performance."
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
          <GameModeSelector value={gameMode} onValueChange={changeMode} />
          <div aria-busy={state !== 'idle'}>
            <LoadoutComparisonTable items={comparison.items} />
          </div>
        </>
      )}
    </div>
  );
}

export default LoadoutComparison;
