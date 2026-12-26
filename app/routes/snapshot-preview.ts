import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { getCachedSnapshot } from '~/.server/snapshots';

import type { Route } from './+types/snapshot-preview';

const headers = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const { snapshotId } = params;
  const log = getRequestLogger(context);
  log.set({
    route: 'routes/snapshot-preview',
    snapshot: { id: snapshotId },
  });

  if (!snapshotId) {
    return Response.json(
      { snapshot: null, error: 'Snapshot ID is required.' },
      { headers, status: 400 },
    );
  }

  try {
    const { data, error } = await getCachedSnapshot(request, snapshotId);
    if (error || !data) {
      log.error('Failed to fetch snapshot preview', {
        snapshot: { id: snapshotId, error },
      });
      return Response.json(
        { snapshot: null, error: 'Unable to load full details for this loadout.' },
        { headers, status: 404 },
      );
    }

    return Response.json({ snapshot: data, error: null }, { headers });
  } catch (err) {
    log.error(
      err instanceof Error ? err : 'Failed to fetch snapshot preview',
      { snapshot: { id: snapshotId } },
    );
    return Response.json(
      { snapshot: null, error: 'Unable to load full details for this loadout.' },
      { headers, status: 500 },
    );
  }
}
