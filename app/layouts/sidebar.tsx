import { log } from 'evlog';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Gamepad2,
  Home,
  Hourglass,
  LogIn,
  Search,
  SquareLibrary,
  UsersRound,
} from 'lucide-react';
import { useEffect } from 'react';
import {
  Link,
  Outlet,
  useFetcher,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router';
import { AppSidebar } from '~/components/app-sidebar';
import { AppBreadcrumbs } from '~/components/breadcrumbs';
import { ChangelogModal } from '~/components/changelog-modal';
import {
  type InspectionContext,
  InspectionContextBar,
} from '~/components/inspection-context';
import { Logo } from '~/components/logo';
import { ModeToggle } from '~/components/mode-toggle';
import { NavUser } from '~/components/nav-user';
import { NavigationPendingIndicator } from '~/components/navigation-pending-indicator';
import { Button, buttonVariants } from '~/components/ui/button';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '~/components/ui/sidebar';
import {
  saveActiveCharacterCache,
  useActiveCharacterCache,
} from '~/hooks/use-active-character-cache';
import {
  useNavigationState,
  useOptionalProfileData,
  useRootData,
} from '~/hooks/use-route-loaders';
import { handleBackNavigation } from '~/lib/navigation';
import { cn } from '~/lib/utils';
import type { RootUser } from '~/root';

function getUserDisplayName(
  signedInUser: RootUser | null | undefined,
  profileResponse: ReturnType<typeof useOptionalProfileData>,
): string {
  if (signedInUser?.displayName) {
    return signedInUser.displayName;
  }
  if (signedInUser?.name) {
    return signedInUser.name;
  }
  if (profileResponse?.profile?.displayName) {
    return profileResponse.profile.displayName;
  }
  return 'Guardian';
}

function getUserCharacters(
  signedInUser: RootUser | null | undefined,
  profileResponse: ReturnType<typeof useOptionalProfileData>,
): Array<{ id: string }> {
  if (signedInUser?.characters && signedInUser.characters.length > 0) {
    return signedInUser.characters;
  }
  if (profileResponse?.type === 'owner') {
    return profileResponse.profile?.characters ?? [];
  }
  return [];
}

export function Sidebar() {
  const { submit } = useFetcher();
  const params = useParams();
  const { characterId } = params;
  const profileResponse = useOptionalProfileData();
  const rootData = useRootData();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationState = useNavigationState();

  const canGoBack = location.pathname !== '/';

  const signedInUser = rootData?.user;
  const isSignedIn = Boolean(
    signedInUser || (profileResponse && profileResponse.isSignedIn),
  );

  const signedInUserId =
    signedInUser?.id ||
    (profileResponse?.auth ? profileResponse.auth.id : undefined);

  const cachedCharId = useActiveCharacterCache(signedInUserId);

  useEffect(() => {
    if (signedInUserId && characterId && profileResponse?.type === 'owner') {
      saveActiveCharacterCache(signedInUserId, characterId);
    }
  }, [characterId, signedInUserId, profileResponse?.type]);

  // Determine user characters
  const userCharacters = getUserCharacters(signedInUser, profileResponse);

  const defaultCharacterId = userCharacters[0]?.id;

  // Active character ID for signed-in user's own profile routes
  const activeUserCharacterId =
    (profileResponse?.type === 'owner' && characterId) ||
    cachedCharId ||
    defaultCharacterId;

  const userDisplayName = getUserDisplayName(signedInUser, profileResponse);

  const baseNav = [
    {
      name: 'Home',
      title: 'Home',
      url: '/',
      icon: Home,
    },
    {
      name: 'Sessions',
      title: 'Sessions',
      url: '/sessions',
      icon: Activity,
    },
    {
      name: 'Search',
      title: 'Search',
      url: '/search',
      icon: Search,
    },
  ];

  let projectsNav: Array<{
    name: string;
    title: string;
    url: string;
    icon: typeof Home;
  }> = [];

  let friendsNav: Array<{
    name: string;
    title: string;
    url: string;
    icon: typeof Home;
  }> = [];

  let projectsLabel: string | undefined;

  const isViewingPublicProfile = Boolean(
    profileResponse && profileResponse.type === 'viewer',
  );

  const isInspectingOther = Boolean(
    isViewingPublicProfile &&
      profileResponse &&
      signedInUserId &&
      profileResponse.profile.id !== signedInUserId,
  );

  const inspecting: InspectionContext | undefined =
    isInspectingOther && profileResponse && signedInUserId
      ? {
          displayName: profileResponse.profile.displayName,
          returnUrl: activeUserCharacterId
            ? `/profile/${signedInUserId}/c/${activeUserCharacterId}`
            : `/profile/${signedInUserId}`,
        }
      : undefined;

  const buildProfileLinks = (
    userId: string,
    charId: string,
    sessionsLabel: string,
  ) => {
    const baseUrl = `/profile/${userId}/c/${charId}`;
    return [
      {
        name: 'Overview',
        title: 'Overview',
        url: baseUrl,
        icon: Gamepad2,
      },
      {
        name: sessionsLabel,
        title: sessionsLabel,
        url: `${baseUrl}/sessions`,
        icon: Hourglass,
      },
      {
        name: 'Loadouts',
        title: 'Loadouts',
        url: `${baseUrl}/loadouts`,
        icon: SquareLibrary,
      },
      {
        name: 'Metrics',
        title: 'Metrics',
        url: `${baseUrl}/metrics`,
        icon: BarChart3,
      },
    ];
  };

  if (isInspectingOther && profileResponse) {
    if (characterId) {
      projectsNav = buildProfileLinks(
        profileResponse.profile.id,
        characterId,
        'Sessions',
      );
    }
  } else if (isViewingPublicProfile && profileResponse && !signedInUserId) {
    if (characterId) {
      projectsLabel = profileResponse.profile.displayName;
      projectsNav = buildProfileLinks(
        profileResponse.profile.id,
        characterId,
        'Sessions',
      );
    }
  } else if (signedInUserId) {
    const baseUrl = activeUserCharacterId
      ? `/profile/${signedInUserId}/c/${activeUserCharacterId}`
      : `/profile/${signedInUserId}`;

    projectsNav = activeUserCharacterId
      ? buildProfileLinks(signedInUserId, activeUserCharacterId, 'My Sessions')
      : [
          {
            name: 'Overview',
            title: 'Overview',
            url: baseUrl,
            icon: Gamepad2,
          },
          {
            name: 'My Sessions',
            title: 'My Sessions',
            url: baseUrl,
            icon: Hourglass,
          },
          {
            name: 'Loadouts',
            title: 'Loadouts',
            url: baseUrl,
            icon: SquareLibrary,
          },
          {
            name: 'Metrics',
            title: 'Metrics',
            url: baseUrl,
            icon: BarChart3,
          },
        ];

    friendsNav = [
      {
        name: 'Fireteam',
        title: 'Fireteam',
        url: activeUserCharacterId
          ? `${baseUrl}/fireteam`
          : `/profile/${signedInUserId}`,
        icon: UsersRound,
      },
    ];
  }

  const navigationData = {
    base: baseNav,
    projects: projectsNav,
    projectsLabel,
    friends: friendsNav,
  };

  return (
    <SidebarProvider>
      <AppSidebar
        navigationData={navigationData}
        inspecting={inspecting}
        headerProps={{
          onClick: () => navigate(`/`),
        }}
        header={
          <div className="flex w-full flex-row items-center gap-4">
            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <Logo className="h-10 w-auto" alt="1 Trick logo" />
            </div>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate font-heading text-2xl font-normal uppercase tracking-wider">
                <span className="text-primary">1</span> Trick
              </span>
            </div>
          </div>
        }
        footer={
          isSignedIn ? (
            <NavUser
              displayName={userDisplayName}
              onLogout={() =>
                submit(null, {
                  method: 'post',
                  action: '/action/logout',
                }).catch((err) =>
                  log.error({
                    action: 'sidebar.logout',
                    message: 'Logout failed',
                    error: err instanceof Error ? err.message : String(err),
                  }),
                )
              }
            />
          ) : (
            <div className="p-2">
              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: 'default', size: 'sm' }),
                  'w-full justify-center gap-2 font-semibold',
                )}
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </Link>
            </div>
          )
        }
      />
      <SidebarInset>
        <header className="flex h-14 w-full min-w-0 max-w-full shrink-0 items-center justify-between gap-1.5 overflow-hidden px-2 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12 sm:px-4 md:h-16">
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            <SidebarTrigger className="-ml-1 shrink-0" />
            {canGoBack && (
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0 touch-manipulation md:hidden"
                onClick={() =>
                  handleBackNavigation(navigate, location.pathname, params)
                }
                aria-label="Go back"
                title="Go back"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <AppBreadcrumbs />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <ChangelogModal />
            <ModeToggle />
          </div>
        </header>
        {inspecting && (
          <InspectionContextBar
            displayName={inspecting.displayName}
            returnUrl={inspecting.returnUrl}
          />
        )}
        <div className="relative flex w-full min-w-0 max-w-full flex-1 flex-col overflow-y-auto overflow-x-hidden px-2.5 pb-4 sm:px-6 xl:mx-auto 2xl:max-w-[1440px] 2xl:p-6">
          <NavigationPendingIndicator scope={navigationState.scope} />
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default Sidebar;
