import { data } from 'react-router';
import { getAuth } from '~/.server/auth';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { getCharacterBaseline, getEquippedBuild } from '~/api';

import type { Route } from './+types/home-context';

const headers = { 'Cache-Control': PRIVATE_NO_STORE_CACHE_CONTROL };

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const { userId, characterId, section } = params;
  const log = getRequestLogger(context);
  log.set({
    route: 'routes/home-context',
    home: { userId, characterId, section },
  });

  const auth = await getAuth(request);
  if (!auth || auth.id !== userId) {
    return data({ section: 'unavailable' } as const, {
      headers,
      status: auth ? 403 : 401,
    });
  }

  const options = {
    path: { userId, characterId },
    auth: auth.accessToken,
    signal: request.signal,
  };

  try {
    if (section === 'build') {
      const { data: build, response } = await getEquippedBuild(options);
      log.set({ home: { backendStatus: response.status } });
      return data({ section, build: build ?? null } as const, { headers });
    }
    if (section === 'baseline') {
      const { data: baseline, response } = await getCharacterBaseline(options);
      log.set({ home: { backendStatus: response.status } });
      return data({ section, baseline: baseline?.overall ?? null } as const, {
        headers,
      });
    }
    return data({ section: 'unavailable' } as const, { headers, status: 404 });
  } catch (error) {
    log.error(error instanceof Error ? error : String(error));
    return data({ section: 'unavailable' } as const, { headers });
  }
}
