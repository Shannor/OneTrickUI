import { getCachedUser } from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import {
  OG_UPSTREAM_TIMEOUT_MS,
  buildOgImageHeaders,
  generateLoadoutOgPng,
  getFallbackOgPng,
} from '~/.server/og-image';
import { getSnapshot } from '~/api';

import type { Route } from './+types/og.loadout.$snapshotId.png';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { snapshotId } = params;
  log.set({
    route: 'routes/og.loadout.$snapshotId.png',
    snapshot: { id: snapshotId },
  });

  try {
    const snapshotRes = await getSnapshot({
      path: { snapshotId },
      signal: AbortSignal.timeout(OG_UPSTREAM_TIMEOUT_MS),
    });
    const snapshot = snapshotRes.data;
    if (snapshotRes.error || !snapshot) {
      if (snapshotRes.response?.status === 404) {
        log.set({
          og: {
            cacheProfile: 'not-found',
            fallback: true,
            reason: 'not_found',
          },
        });
        const fallback = await getFallbackOgPng();
        return new Response(new Uint8Array(fallback), {
          status: 200,
          headers: buildOgImageHeaders('not-found'),
        });
      }

      log.error(
        snapshotRes.error instanceof Error
          ? snapshotRes.error
          : String(snapshotRes.error ?? 'Failed to fetch snapshot'),
        {
          step: 'fetch_snapshot_for_og',
          snapshotId,
          upstreamStatus: snapshotRes.response?.status,
        },
      );
      log.set({
        og: {
          cacheProfile: 'fallback',
          fallback: true,
          reason: 'snapshot_fetch_failed',
        },
      });
      const fallback = await getFallbackOgPng();
      return new Response(new Uint8Array(fallback), {
        status: 200,
        headers: buildOgImageHeaders('fallback'),
      });
    }

    const { data: profile } = await getCachedUser(
      request,
      snapshot.userId,
    ).catch(() => ({ data: undefined }));

    const pngBuffer = await generateLoadoutOgPng({
      snapshot,
      profile,
    });

    log.set({
      og: {
        cacheProfile: 'completed',
        fallback: false,
      },
    });

    return new Response(new Uint8Array(pngBuffer), {
      status: 200,
      headers: buildOgImageHeaders('completed'),
    });
  } catch (err) {
    log.error(err instanceof Error ? err : String(err), {
      step: 'generate_loadout_og_image',
      snapshotId,
    });
    log.set({
      og: {
        cacheProfile: 'fallback',
        fallback: true,
        reason: 'render_error',
      },
    });
    const fallback = await getFallbackOgPng();
    return new Response(new Uint8Array(fallback), {
      status: 200,
      headers: buildOgImageHeaders('fallback'),
    });
  }
}
