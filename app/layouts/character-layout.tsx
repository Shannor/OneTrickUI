import { Outlet, useLocation, useMatch, useParams } from 'react-router';
import { CharacterSwitcher } from '~/components/character-switcher';
import { LoadoutCompareDock } from '~/components/loadout-compare-dock';
import {
  LoadoutCompareTrayContext,
  useCharacterCompareTray,
} from '~/hooks/use-loadout-compare-tray';
import { useProfileData } from '~/hooks/use-route-loaders';
import { useSearchParamUpdater } from '~/hooks/use-search-param-updater';

const PRESERVED_SUB_ROUTES = new Set([
  'loadouts',
  'sessions',
  'metrics',
  'fireteam',
]);

export function buildCharacterSwitchHref(
  profileId: string,
  currentCharacterId: string | undefined,
  nextCharacterId: string,
  pathname: string,
): string {
  const basePrefix = `/profile/${profileId}/c/${currentCharacterId}`;
  let suffix = '';

  if (currentCharacterId && pathname.startsWith(basePrefix)) {
    const rest = pathname.slice(basePrefix.length).replace(/^\//, '');
    const topSegment = rest.split('/')[0];
    if (
      topSegment &&
      PRESERVED_SUB_ROUTES.has(topSegment) &&
      !rest.includes('/')
    ) {
      suffix = `/${topSegment}`;
    }
  }

  return `/profile/${profileId}/c/${nextCharacterId}${suffix}`;
}

export function CharacterLayout() {
  const { characterId } = useParams();
  const location = useLocation();
  const response = useProfileData();

  if (response.type === 'error') {
    return <Outlet />;
  }

  const { profile } = response;
  const characters = profile.characters ?? [];

  const buildCharacterHref = (nextCharacterId: string) =>
    buildCharacterSwitchHref(
      profile.id,
      characterId,
      nextCharacterId,
      location.pathname,
    );

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <CharacterSwitcher
        characters={characters}
        activeCharacterId={characterId}
        buildCharacterHref={buildCharacterHref}
        isInspecting={!response.isOwner && response.isSignedIn}
      />

      {response.type === 'owner' && characterId ? (
        <CharacterComparison
          characterPath={`/profile/${profile.id}/c/${characterId}`}
        />
      ) : (
        <Outlet />
      )}
    </div>
  );
}

export function CharacterComparison({
  characterPath,
}: {
  characterPath: string;
}) {
  const { updateSearchParams } = useSearchParamUpdater();
  const isLoadouts = useMatch('/profile/:id/c/:characterId/loadouts');
  const updateLoadoutsSearch = isLoadouts ? updateSearchParams : undefined;
  const { tray, comparePage } = useCharacterCompareTray(
    characterPath,
    updateLoadoutsSearch,
  );
  const showDock = !comparePage && tray.builds.length > 0;

  return (
    <LoadoutCompareTrayContext.Provider value={tray}>
      <Outlet context={updateLoadoutsSearch} />
      {showDock && (
        <>
          <div
            aria-hidden="true"
            className="h-[max(3rem,env(safe-area-inset-bottom))] md:h-12"
          />
          <LoadoutCompareDock />
        </>
      )}
    </LoadoutCompareTrayContext.Provider>
  );
}

export default CharacterLayout;
