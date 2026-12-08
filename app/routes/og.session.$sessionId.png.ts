import { getCachedUser } from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import {
  OG_UPSTREAM_TIMEOUT_MS,
  buildOgImageHeaders,
  generateSessionOgPng,
  getFallbackOgPng,
} from '~/.server/og-image';
import { getSessionDetail } from '~/api';

import type { Route } from './+types/og.session.$sessionId.png';

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { sessionId } = params;
  log.set({
    route: 'routes/og.session.$sessionId.png',
    session: { id: sessionId },
  });

  try {
    const sessionRes = await getSessionDetail({
      path: { sessionId },
      signal: AbortSignal.timeout(OG_UPSTREAM_TIMEOUT_MS),
    });
    if (sessionRes.error || !sessionRes.data) {
      if (sessionRes.response?.status === 404) {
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
        sessionRes.error instanceof Error
          ? sessionRes.error
          : String(sessionRes.error ?? 'Failed to fetch session'),
        {
          step: 'fetch_session_for_og',
          sessionId,
          upstreamStatus: sessionRes.response?.status,
        },
      );
      log.set({
        og: {
          cacheProfile: 'fallback',
          fallback: true,
          reason: 'session_fetch_failed',
        },
      });
      const fallback = await getFallbackOgPng();
      return new Response(new Uint8Array(fallback), {
        status: 200,
        headers: buildOgImageHeaders('fallback'),
      });
    }

    const { session, matches } = sessionRes.data;
    const { data: profile } = await getCachedUser(
      request,
      session.userId,
    ).catch(() => ({ data: undefined }));

    const pngBuffer = await generateSessionOgPng({
      session,
      matches,
      profile,
    });

    const cacheProfile = session.status === 'pending' ? 'active' : 'completed';
    log.set({
      og: {
        cacheProfile,
        fallback: false,
      },
    });

    return new Response(new Uint8Array(pngBuffer), {
      status: 200,
      headers: buildOgImageHeaders(cacheProfile),
    });
  } catch (err) {
    log.error(err instanceof Error ? err : String(err), {
      step: 'generate_session_og_image',
      sessionId,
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
