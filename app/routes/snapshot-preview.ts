import { data } from 'react-router';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { getCachedSnapshot } from '~/.server/snapshots';

import type { Route } from './+types/snapshot-preview';

const headers = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };

function jsonBigIntReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const { snapshotId } = params;
  const log = getRequestLogger(context);
  log.set({
    route: 'routes/snapshot-preview',
    snapshot: { id: snapshotId },
  });

  if (!snapshotId) {
    return data(
      { snapshot: null, error: 'Snapshot ID is required.' },
      { headers, status: 400 },
    );
  }

  try {
    const result = await getCachedSnapshot(request, snapshotId);
    if (result.error || !result.data) {
      const upstreamStatus = result.response?.status;
      const status = upstreamStatus === 404 ? 404 : 502;
      log.error('Failed to fetch snapshot preview', {
        snapshot: { id: snapshotId, status: upstreamStatus, error: result.error },
      });
      return data(
        {
          snapshot: null,
          error:
            status === 404
              ? 'This loadout could not be found.'
              : 'Unable to load full details for this loadout.',
        },
        { headers, status },
      );
    }

    const isTurboDataRequest = new URL(request.url).pathname.endsWith('.data');
    if (isTurboDataRequest) {
      return data({ snapshot: result.data, error: null }, { headers });
    }

    return new Response(
      JSON.stringify({ snapshot: result.data, error: null }, jsonBigIntReplacer),
      {
        status: 200,
        headers: {
          ...headers,
          'Content-Type': 'application/json; charset=utf-8',
        },
      },
    );
  } catch (err) {
    log.error(
      err instanceof Error ? err : 'Failed to fetch snapshot preview',
      { snapshot: { id: snapshotId } },
    );
    return data(
      { snapshot: null, error: 'Unable to load full details for this loadout.' },
      { headers, status: 500 },
    );
  }
}
