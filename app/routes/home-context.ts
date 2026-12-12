import { getAuth } from '~/.server/auth';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import {
  type EquippedBuild,
  type EquippedBuildItem,
  getCharacterBaseline,
  getEquippedBuild,
} from '~/api';
import type {
  HomeBuild,
  HomeBuildItem,
  HomeContextResult,
} from '~/lib/home-context';

import type { Route } from './+types/home-context';

function homeContextResponse(result: HomeContextResult, status = 200) {
  return Response.json(result, { headers, status });
}

function toDisplayItem(item: EquippedBuildItem): HomeBuildItem {
  return {
    bucketHash: String(item.bucketHash),
    name: item.name,
    iconUrl: item.iconUrl,
    itemType: item.itemType,
    isExotic: item.isExotic,
  };
}

function toDisplayBuild(build: EquippedBuild): HomeBuild {
  return {
    checkedAt: build.checkedAt.toISOString(),
    matchedSnapshotId: build.matchedSnapshotId,
    subclass: build.subclass && toDisplayItem(build.subclass),
    weapons: build.weapons.map(toDisplayItem),
    exoticArmor: build.exoticArmor.map(toDisplayItem),
  };
}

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
    return homeContextResponse({ section: 'unavailable' }, auth ? 403 : 401);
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
      return homeContextResponse({
        section,
        build: build ? toDisplayBuild(build) : null,
      });
    }
    if (section === 'baseline') {
      const { data: baseline, response } = await getCharacterBaseline(options);
      log.set({ home: { backendStatus: response.status } });
      return homeContextResponse({
        section,
        baseline: baseline?.overall ?? null,
      });
    }
    return homeContextResponse({ section: 'unavailable' }, 404);
  } catch (error) {
    log.error(error instanceof Error ? error : String(error));
    return homeContextResponse({ section: 'unavailable' });
  }
}
