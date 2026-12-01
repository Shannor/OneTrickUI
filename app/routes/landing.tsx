import {
  Activity,
  ArrowRight,
  BarChart3,
  Radio,
  Swords,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { getAuth, getCachedUser } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { getPreferences } from '~/.server/preferences';
import { type Profile, type Session, getSessions } from '~/api';
import { ActiveSessionCard } from '~/components/active-session-card';
import { LoadingButton } from '~/components/loading-button';
import { Logo } from '~/components/logo';
import { buttonVariants } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { useActiveCharacterCache } from '~/hooks/use-active-character-cache';
import { useIsNavigating } from '~/hooks/use-route-loaders';
import { clampSessionCount } from '~/lib/query-params';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/landing';

const LANDING_SESSIONS_COUNT = clampSessionCount(20);

export async function loader({ request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  log.set({ route: 'routes/landing' });
  const [auth, preferences] = await Promise.all([
    getAuth(request),
    getPreferences(request),
  ]);
  let profile: Profile | null = null;
  let selectedCharacterId: string | null = null;

  const userProfilePromise = auth
    ? getCachedUser(request, auth.id)
    : Promise.resolve(undefined);

  // Fetch lightweight public stats for the landing page
  try {
    const [userRes, pendingRes, recentRes] = await Promise.all([
      userProfilePromise,
      getSessions({
        query: { count: LANDING_SESSIONS_COUNT, page: 0, status: 'pending' },
      }),
      getSessions({
        query: { count: LANDING_SESSIONS_COUNT, page: 0, status: 'complete' },
      }),
    ]);

    if (userRes?.data) {
      profile = userRes.data;
      const prefCharId = preferences.character?.id;
      const isValid = profile.characters?.some((c) => c.id === prefCharId);
      if (isValid && prefCharId) {
        selectedCharacterId = prefCharId;
      }
    }

    const activeSessions: Session[] = pendingRes.data ?? [];
    const recent: Session[] = recentRes.data ?? [];
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const sevenDayMs = 7 * oneDayMs;

    const sortedActive = [...activeSessions].sort((a, b) => {
      const timeA = new Date(a.startedAt).getTime();
      const timeB = new Date(b.startedAt).getTime();
      return timeB - timeA;
    });

    const sortedRecent = [...recent].sort((a, b) => {
      const timeA = a.completedAt
        ? new Date(a.completedAt).getTime()
        : new Date(a.startedAt).getTime();
      const timeB = b.completedAt
        ? new Date(b.completedAt).getTime()
        : new Date(b.startedAt).getTime();
      return timeB - timeA;
    });

    const todayCount = sortedRecent.filter((s) => {
      const t = s.completedAt ? new Date(s.completedAt).getTime() : 0;
      return t > 0 && now - t <= oneDayMs;
    }).length;

    const weekCount = sortedRecent.filter((s) => {
      const t = s.completedAt ? new Date(s.completedAt).getTime() : 0;
      return t > 0 && now - t <= sevenDayMs;
    }).length;

    // Trim recent and active to top 6 for UI grid
    const recentTop = sortedRecent.slice(0, 6);
    const activeTop = sortedActive.slice(0, 6);

    // Collect all user IDs from recent and active sessions to fetch profiles
    const userIds = Array.from(
      new Set([
        ...recentTop.map((s) => s.userId),
        ...activeTop.map((s) => s.userId),
      ]),
    );

    const profilesList = await Promise.all(
      userIds.map(async (userId) => {
        const { data: userProfile, error } = await getCachedUser(
          request,
          userId,
        );
        if (error) {
          return null;
        }
        return userProfile;
      }),
    );

    const sessionProfiles = profilesList.reduce<Record<string, Profile>>(
      (state, current) => {
        if (current) {
          state[current.id] = current;
        }
        return state;
      },
      {},
    );

    log.set({
      landing: {
        activeCount: activeSessions.length,
        todayCount,
        weekCount,
        authenticated: Boolean(auth),
      },
    });
    if (!auth && !pendingRes.error && !recentRes.error) {
      markPublicCacheable(context);
    }
    return {
      activeCount: activeSessions.length,
      activeSessions: activeTop,
      recent: recentTop,
      todayCount,
      weekCount,
      auth,
      recentProfiles: sessionProfiles,
      profile,
      selectedCharacterId,
    };
  } catch (e) {
    optOutPublicCache(context);
    log.error(e instanceof Error ? e : String(e), {
      step: 'load_landing_stats',
    });
    return {
      activeCount: 0,
      activeSessions: [] as Session[],
      recent: [] as Session[],
      todayCount: 0,
      weekCount: 0,
      auth,
      profile,
      selectedCharacterId: null,
      recentProfiles: {},
    };
  }
}

export function Landing({ loaderData }: Route.ComponentProps) {
  const [isLoading] = useIsNavigating();
  const {
    activeCount,
    activeSessions,
    recent,
    todayCount,
    weekCount,
    profile,
    recentProfiles,
    selectedCharacterId,
  } = loaderData ?? {
    activeCount: 0,
    activeSessions: [],
    recent: [],
    todayCount: 0,
    weekCount: 0,
    auth: null,
    recentProfiles: {},
    selectedCharacterId: null,
  };

  const cachedCharId = useActiveCharacterCache(profile?.id);
  const validCachedCharId =
    cachedCharId && profile?.characters?.some((c) => c.id === cachedCharId)
      ? cachedCharId
      : null;

  const targetCharacterId =
    validCachedCharId ||
    selectedCharacterId ||
    (profile?.characters?.[0]?.id ?? null);
  const continueUrl = profile
    ? targetCharacterId
      ? `/profile/${profile.id}/c/${targetCharacterId}`
      : `/profile/${profile.id}`
    : '/login';

  const origin = getSiteOrigin();
  const pageTitle = '1 Trick — Destiny 2 PvP Loadout & Session Tracker';
  const pageDescription =
    'Track your Destiny 2 PvP performance across game modes, analyze real-time sessions, and inspect community loadout snapshots.';
  const canonicalUrl = 'https://d2onetrick.com/';

  return (
    <div className="flex h-full flex-col justify-between gap-12">
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={`${origin}/og-image.png`} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={`${origin}/twitter-image.png`} />
      <link rel="canonical" href={canonicalUrl} />

      {/* Hero Section */}
      <div className="container mx-auto flex flex-col gap-4 px-4 pt-4 text-center">
        <Logo className="mx-auto mb-2 h-16 w-auto" alt="1 Trick logo" />

        <h1 className="mx-auto max-w-4xl text-balance font-heading text-4xl font-normal uppercase tracking-wider text-foreground drop-shadow-sm sm:text-5xl md:text-6xl">
          <span className="text-primary">1</span> Trick
        </h1>

        <p className="mx-auto mt-2 max-w-2xl text-balance text-muted-foreground sm:text-lg">
          Track active Destiny 2 PvP sessions, inspect community loadouts, and
          uncover deep performance insights across game modes.
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <LoadingButton
            asChild
            isLoading={isLoading}
            size="lg"
            className="w-full justify-center sm:w-60"
          >
            {profile ? (
              <Link to={continueUrl}>Continue to {profile.displayName}</Link>
            ) : (
              <Link to="/login">Start a Session</Link>
            )}
          </LoadingButton>

          <Link
            to="/sessions"
            className={cn(
              buttonVariants({ variant: 'outline', size: 'lg' }),
              'w-full justify-center gap-2 font-medium sm:w-60',
            )}
          >
            <Activity className="h-4 w-4 text-primary" />
            <span>Browse Sessions</span>
          </Link>
        </div>
      </div>

      {/* Feature Highlights Grid */}
      <section className="container mx-auto px-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="bg-card/50 backdrop-blur">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-primary">
                <Radio className="h-5 w-5" />
                <CardTitle className="text-xl font-bold">
                  Active Feeds
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <CardDescription className="text-xs">
                Inspect active tracking feeds from Guardians currently playing
                in real-time.
              </CardDescription>
            </CardContent>
          </Card>

          <Card className="bg-card/50 backdrop-blur">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-primary">
                <BarChart3 className="h-5 w-5" />
                <CardTitle className="text-xl font-bold">
                  Loadout Analytics
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <CardDescription className="text-xs">
                Analyze win rates, kills, and weapon efficiency across loadout
                snapshots.
              </CardDescription>
            </CardContent>
          </Card>

          <Card className="bg-card/50 backdrop-blur">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-primary">
                <Users className="h-5 w-5" />
                <CardTitle className="text-xl font-bold">
                  Community Exploration
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <CardDescription className="text-xs">
                Browse player sessions, inspect fireteams, and learn from top
                performers.
              </CardDescription>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Stats Preview & Active Community Sessions */}
      <section className="container mx-auto space-y-12 px-4 pb-16">
        {/* Quick Metrics Cards */}
        <div className="grid gap-6 sm:grid-cols-3">
          <Link to="/sessions" className="group block">
            <Card className="h-full cursor-pointer transition-all group-hover:border-primary group-hover:shadow-md">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between uppercase tracking-wide">
                  <span>Active Sessions</span>
                  <Radio className="h-4 w-4 animate-pulse text-primary" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-heading text-4xl font-normal tracking-wide">
                  {activeCount}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Currently active & being tracked
                </p>
                <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-primary">
                  <span>View all active feeds</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </CardContent>
            </Card>
          </Link>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="uppercase tracking-wide">
                Last 24 Hours
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="font-heading text-4xl font-normal tracking-wide">
                {todayCount}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Sessions completed in last 24h
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="uppercase tracking-wide">
                This Week
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="font-heading text-4xl font-normal tracking-wide">
                {weekCount}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Sessions completed in last 7 days
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions Feed */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-xl font-bold tracking-tight">
                <Radio className="h-5 w-5 animate-pulse text-primary" />
                Active Sessions
              </h3>
              <p className="text-xs text-muted-foreground">
                Click any session card to view active games and loadouts as they
                happen.
              </p>
            </div>
            <Link
              to="/sessions"
              className="flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              <span>View all ({activeCount})</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {activeSessions.length === 0 ? (
            <Card className="border-dashed p-8 text-center">
              <CardContent className="flex flex-col items-center justify-center p-0">
                <Activity className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <h4 className="font-semibold text-foreground">
                  No Active Sessions
                </h4>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Be the first Guardian to start a tracking session right now!
                </p>
                <Link
                  to="/login"
                  className={cn(
                    buttonVariants({ variant: 'default', size: 'sm' }),
                    'mt-4',
                  )}
                >
                  Start a Session
                </Link>
              </CardContent>
            </Card>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeSessions.map((s) => (
                <li key={s.id} className="text-left">
                  <ActiveSessionCard
                    session={s}
                    profile={recentProfiles[s.userId]}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Community Sessions List */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-xl font-bold tracking-tight">
                <Swords className="h-5 w-5 text-primary" />
                Recent Community Sessions
              </h3>
              <p className="text-xs text-muted-foreground">
                View completed PvP tracking sessions and loadout performance.
              </p>
            </div>
          </div>

          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No completed sessions yet. Start your own session to be featured!
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map((s) => (
                <li key={s.id} className="text-left">
                  <ActiveSessionCard
                    session={s}
                    profile={recentProfiles[s.userId]}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Footer Attribution */}
      <footer className="container mx-auto px-4 pb-8 text-center text-xs text-muted-foreground">
        skein circle by Alexander Skowalsky from{' '}
        <Link
          to="https://thenounproject.com/browse/icons/term/skein-circle/"
          reloadDocument
          target="_blank"
          className="hover:text-blue-400"
          title="skein circle Icons"
        >
          Noun Project
        </Link>{' '}
        (CC BY 3.0)
      </footer>
    </div>
  );
}

export default Landing;
