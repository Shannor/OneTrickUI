import { FlaskConical, Users } from 'lucide-react';
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  data,
  useLocation,
} from 'react-router';
import { optOutPublicCache } from '~/.server/cache-control';
import { loadDevMockFireteam } from '~/.server/dev-fireteam-mock';
import { getFireteamData } from '~/.server/fireteam';
import { getRequestLogger } from '~/.server/logger';
import { setPreferences } from '~/.server/preferences';
import type { FireteamMember } from '~/api';
import { Empty } from '~/components/empty';
import {
  BulkStartErrorAlert,
  BulkStartResultsSummary,
  FireteamHeader,
  FireteamMemberGrid,
  FireteamMeta,
  FireteamPageHeader,
  FireteamProvider,
  StartFireteamBar,
} from '~/components/fireteam';
import { buttonVariants } from '~/components/ui/button';
import {
  type DevFireteamMockScenario,
  buildFireteamCharacterMap,
  isFailedFireteamActionResult,
  mergeFireteamCharacterPreferences,
} from '~/lib/fireteam-sessions';
import { cn } from '~/lib/utils';

import type { Route } from './+types/fireteam';

const DEV_MOCK_SCENARIOS: Array<{
  id: DevFireteamMockScenario;
  label: string;
}> = [
  { id: 'mixed', label: 'Mixed (1 Active, 2 Ready)' },
  { id: 'race', label: 'Race (Started + Skipped)' },
  { id: 'all-inactive', label: 'All Ready' },
  { id: 'all-active', label: 'All Active' },
];

interface DevFireteamMockBannerProps {
  scenario: DevFireteamMockScenario;
  pathname: string;
}

function DevFireteamMockBanner({
  scenario,
  pathname,
}: DevFireteamMockBannerProps) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-amber-500/50 bg-amber-500/10 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
        <FlaskConical className="h-4 w-4 shrink-0" />
        <span>Dev Mock Fireteam ({scenario})</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {DEV_MOCK_SCENARIOS.map((item) => (
          <Link
            key={item.id}
            to={`${pathname}?mock=${item.id}`}
            reloadDocument
            className={cn(
              'rounded px-2 py-1 font-medium transition-colors',
              scenario === item.id
                ? 'bg-amber-500 text-amber-950'
                : 'bg-background/70 text-foreground hover:bg-background',
            )}
          >
            {item.label}
          </Link>
        ))}
        <Link
          to={pathname}
          reloadDocument
          className="rounded px-2 py-1 font-medium text-muted-foreground hover:bg-background hover:text-foreground"
        >
          Exit Mock
        </Link>
      </div>
    </div>
  );
}

export async function loader({ request, context }: Route.LoaderArgs) {
  optOutPublicCache(context);
  const log = getRequestLogger(context);
  log.set({ route: 'routes/fireteam' });

  let members: FireteamMember[] = [];
  let selectedCharacters: Record<string, string> | undefined;
  let devMockScenario: DevFireteamMockScenario | undefined;

  const devMock = import.meta.env.DEV
    ? await loadDevMockFireteam(request)
    : undefined;

  if (devMock) {
    members = devMock.members;
    selectedCharacters = devMock.selectedCharacters;
    devMockScenario = devMock.devMockScenario;
    log.set({
      fireteam: {
        memberCount: members.length,
        devMockScenario,
      },
    });
  } else {
    const response = await getFireteamData(request);
    if (response.status === 'error') {
      const loadError =
        response.error !== 'Not authenticated' ? response.error : undefined;
      return data({
        members: [] as FireteamMember[],
        fireteamMemWithCharacters: {} as Record<string, string>,
        devMockScenario: undefined as DevFireteamMockScenario | undefined,
        loadError,
      });
    }
    members = Array.isArray(response.fireteam) ? response.fireteam : [];
    selectedCharacters = response.selectedCharacters;
    log.set({ fireteam: { memberCount: members.length } });
  }

  const withCharacters = buildFireteamCharacterMap(members, selectedCharacters);
  const persistedPreferences = mergeFireteamCharacterPreferences(
    selectedCharacters,
    withCharacters,
  );

  const headers = await setPreferences(request, {
    fireteam: persistedPreferences,
  });

  return data(
    {
      members,
      fireteamMemWithCharacters: withCharacters,
      devMockScenario,
      loadError: undefined as string | undefined,
    },
    {
      ...headers,
    },
  );
}

export function shouldRevalidate({
  actionResult,
  actionStatus,
  formAction,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs): boolean {
  if (formMethod && formMethod !== 'GET') {
    if (isFailedFireteamActionResult(actionResult, actionStatus)) {
      return false;
    }
    if (formAction === '/action/set-fireteam' && actionResult === null) {
      return false;
    }
  }
  return defaultShouldRevalidate;
}

export function Fireteam({ loaderData, params }: Route.ComponentProps) {
  const { members, fireteamMemWithCharacters, devMockScenario, loadError } =
    loaderData;
  const location = useLocation();
  const { id, characterId } = params ?? {};

  if (members.length === 0) {
    const emptyTitle = loadError
      ? 'Unable to load Fireteam'
      : 'You are currently offline.';
    const emptyDescription =
      loadError ??
      "Refresh once you're signed in to Destiny 2 and have chosen your character.";

    return (
      <div className="flex w-full flex-col gap-6">
        <FireteamMeta id={id} characterId={characterId} />
        <FireteamPageHeader />
        <div className="flex w-full flex-col items-center gap-4">
          <Empty
            title={emptyTitle}
            description={emptyDescription}
            icon={
              <Users className="h-16 w-16 self-center text-muted-foreground" />
            }
          />
          {import.meta.env.DEV && (
            <Link
              to={`${location.pathname}?mock=mixed`}
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'gap-2',
              )}
            >
              <FlaskConical className="h-4 w-4" />
              Preview Dev Mock Fireteam
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <FireteamProvider
      members={members}
      fireteamMemWithCharacters={fireteamMemWithCharacters}
      devMockScenario={import.meta.env.DEV ? devMockScenario : undefined}
    >
      <div className="flex w-full flex-col gap-6">
        <FireteamMeta id={id} characterId={characterId} />

        {import.meta.env.DEV && devMockScenario && (
          <DevFireteamMockBanner
            scenario={devMockScenario}
            pathname={location.pathname}
          />
        )}

        <FireteamHeader />

        <StartFireteamBar>
          <BulkStartErrorAlert />
          <BulkStartResultsSummary />
        </StartFireteamBar>

        <FireteamMemberGrid />
      </div>
    </FireteamProvider>
  );
}

export default Fireteam;
