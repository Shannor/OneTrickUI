import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { Link, useLoaderData } from 'react-router';
import { getAuth, getCachedUser } from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import { type Profile, type Session, getSessions } from '~/api';
import { ActiveSessionCard } from '~/components/active-session-card';
import { Button, buttonVariants } from '~/components/ui/button';
import { useNavigationState } from '~/hooks/use-route-loaders';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/community-sessions';

const PAGE_SIZE = 12;

export async function loader({ request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const url = new URL(request.url);
  const rawPage = Number(url.searchParams.get('page') || '1');
  const page = Math.max(1, Number.isNaN(rawPage) ? 1 : rawPage);
  const apiPage = page - 1;
  const statusParam = url.searchParams.get('status') || 'all';
  log.set({
    route: 'routes/community-sessions',
    communitySessions: { page, status: statusParam },
  });

  const statusFilter =
    statusParam === 'pending' || statusParam === 'complete'
      ? statusParam
      : undefined;

  const auth = await getAuth(request);
  let userProfile: Profile | null = null;
  const userProfilePromise = auth?.id
    ? getCachedUser(request, auth.id).catch(() => null)
    : Promise.resolve(null);

  try {
    const [userProfileRes, sessionsRes] = await Promise.all([
      userProfilePromise,
      getSessions({
        query: {
          count: PAGE_SIZE,
          page: apiPage,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      }),
    ]);
    userProfile = userProfileRes?.data ?? null;
    const sessions: Session[] = sessionsRes.data ?? [];

    const userActiveSession = sessions.find(
      (s) => s.userId === auth?.id && s.status === 'pending',
    );
    const userCharacterId =
      userActiveSession?.characterId || userProfile?.characters?.[0]?.id;

    const userIds = Array.from(new Set(sessions.map((s) => s.userId)));

    const profilesList = await Promise.all(
      userIds.map(async (userId) => {
        const { data: profile, error } = await getCachedUser(request, userId);
        if (error) {
          return null;
        }
        return profile;
      }),
    );

    const profiles = profilesList.reduce<Record<string, Profile>>(
      (state, current) => {
        if (current) {
          state[current.id] = current;
        }
        return state;
      },
      {},
    );

    return {
      sessions,
      profiles,
      auth,
      page,
      status: statusParam,
      userActiveSession,
      userCharacterId,
    };
  } catch (e) {
    log.error(e instanceof Error ? e : String(e), {
      communitySessions: { page, status: statusParam },
    });
    return {
      sessions: [] as Session[],
      profiles: {},
      auth,
      page,
      status: statusParam,
      userActiveSession: undefined,
      userCharacterId: undefined,
    };
  }
}

function getActionTarget({
  auth,
  userActiveSession,
  userCharacterId,
}: {
  auth?: { id: string } | null;
  userActiveSession?: Session;
  userCharacterId?: string;
}): string {
  if (!auth) {
    return '/login';
  }
  if (userActiveSession) {
    return `/profile/${auth.id}/c/${userActiveSession.characterId}/sessions/${userActiveSession.id}`;
  }
  if (userCharacterId) {
    return `/profile/${auth.id}/c/${userCharacterId}/sessions`;
  }
  return `/profile/${auth.id}`;
}

function getActionLabel({
  auth,
  userActiveSession,
}: {
  auth?: { id: string } | null;
  userActiveSession?: Session;
}): string {
  if (!auth) {
    return 'Sign In to Track';
  }
  if (userActiveSession) {
    return 'View My Active Session';
  }
  return 'Go to My Sessions';
}

export function CommunitySessionsPage() {
  const {
    sessions,
    profiles,
    auth,
    page,
    status,
    userActiveSession,
    userCharacterId,
  } = useLoaderData<typeof loader>();
  const { isSameRoute: isUpdating } = useNavigationState();

  const actionUrl = getActionTarget({
    auth,
    userActiveSession,
    userCharacterId,
  });

  const actionLabel = getActionLabel({
    auth,
    userActiveSession,
  });

  const hasNextPage = sessions.length === PAGE_SIZE;

  const buildFilterUrl = (newStatus: string) => {
    const params = new URLSearchParams();
    if (newStatus !== 'all') {
      params.set('status', newStatus);
    }
    const query = params.toString();
    return query ? `?${query}` : '?';
  };

  const buildPageUrl = (newPage: number) => {
    const params = new URLSearchParams();
    if (newPage > 1) {
      params.set('page', newPage.toString());
    }
    if (status !== 'all') {
      params.set('status', status);
    }
    const query = params.toString();
    return query ? `?${query}` : '?';
  };

  const origin = getSiteOrigin();

  return (
    <div className="flex w-full flex-1 flex-col justify-start gap-8">
      <title>Sessions — 1 Trick</title>
      <meta
        name="description"
        content="Browse Destiny 2 PvP tracking sessions. View live player stats, loadouts, and game logs."
      />
      <meta property="og:title" content="Sessions — 1 Trick" />
      <meta
        property="og:description"
        content="Browse Destiny 2 PvP tracking sessions. View live player stats, loadouts, and game logs."
      />
      <meta property="og:type" content="website" />
      <meta property="og:url" content="https://d2onetrick.com/sessions" />
      <meta property="og:image" content={`${origin}/og-image.png`} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content="Sessions — 1 Trick" />
      <meta
        name="twitter:description"
        content="Browse Destiny 2 PvP tracking sessions. View live player stats, loadouts, and game logs."
      />
      <meta name="twitter:image" content={`${origin}/twitter-image.png`} />
      <link rel="canonical" href="https://d2onetrick.com/sessions" />
      <CommunitySessionsHeader
        actionUrl={actionUrl}
        actionLabel={actionLabel}
      />

      <CommunitySessionsFilterTabs
        status={status}
        page={page}
        buildFilterUrl={buildFilterUrl}
      />

      <div
        aria-busy={isUpdating}
        className={cn(
          'transition-opacity duration-150',
          isUpdating && 'opacity-60',
        )}
      >
        <CommunitySessionsGrid
          sessions={sessions}
          profiles={profiles}
          page={page}
          auth={auth}
          actionUrl={actionUrl}
          actionLabel={actionLabel}
          buildPageUrl={buildPageUrl}
        />
      </div>

      {(page > 1 || hasNextPage) && (
        <CommunitySessionsPagination
          page={page}
          hasNextPage={hasNextPage}
          buildPageUrl={buildPageUrl}
        />
      )}
    </div>
  );
}

export function CommunitySessionsHeader({
  actionUrl,
  actionLabel,
}: {
  actionUrl: string;
  actionLabel: string;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-normal tracking-wide md:text-4xl">
          <Users className="h-8 w-8 text-primary" />
          Sessions
        </h1>
        <p className="mt-1 text-muted-foreground">
          Browse PvP tracking sessions logged by Guardians across the community.
        </p>
      </div>

      <Link
        to={actionUrl}
        prefetch="intent"
        className={cn(
          buttonVariants({ variant: 'default' }),
          'shrink-0 text-sm font-semibold',
        )}
      >
        {actionLabel}
      </Link>
    </div>
  );
}

export function CommunitySessionsFilterTabs({
  status,
  page,
  buildFilterUrl,
}: {
  status: string;
  page: number;
  buildFilterUrl: (newStatus: string) => string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={buildFilterUrl('all')}
          className={cn(
            buttonVariants({
              variant: status === 'all' ? 'default' : 'outline',
              size: 'sm',
            }),
            'min-h-11 touch-manipulation sm:min-h-9',
          )}
        >
          All Sessions
        </Link>
        <Link
          to={buildFilterUrl('pending')}
          className={cn(
            buttonVariants({
              variant: status === 'pending' ? 'default' : 'outline',
              size: 'sm',
            }),
            'min-h-11 touch-manipulation sm:min-h-9',
          )}
        >
          Active Only
        </Link>
        <Link
          to={buildFilterUrl('complete')}
          className={cn(
            buttonVariants({
              variant: status === 'complete' ? 'default' : 'outline',
              size: 'sm',
            }),
            'min-h-11 touch-manipulation sm:min-h-9',
          )}
        >
          Completed Only
        </Link>
      </div>

      <span className="text-xs font-medium text-muted-foreground">
        Page {page}
      </span>
    </div>
  );
}

export function CommunitySessionsGrid({
  sessions,
  profiles,
  page,
  auth,
  actionUrl,
  actionLabel,
  buildPageUrl,
}: {
  sessions: Session[];
  profiles: Record<string, Profile>;
  page: number;
  auth: any;
  actionUrl: string;
  actionLabel: string;
  buildPageUrl: (page: number) => string;
}) {
  if (sessions.length === 0) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed p-8 text-center">
        <Users className="mb-4 h-12 w-12 text-muted-foreground/50" />
        <h3 className="text-xl font-semibold">No Sessions Found</h3>
        <p className="mt-2 max-w-md text-balance text-sm text-muted-foreground">
          {page > 1
            ? 'No sessions found on this page. Try navigating back to earlier pages.'
            : auth
              ? 'No community sessions found matching your filter. Head over to your sessions page to start tracking!'
              : 'No community sessions found matching your filter. Sign in to start your own tracking session!'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link to={buildPageUrl(1)}>Back to Page 1</Link>
            </Button>
          )}
          <Link
            to={actionUrl}
            className={cn(
              buttonVariants({ variant: 'default' }),
              'font-medium',
            )}
          >
            {actionLabel}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {sessions.map((session) => (
        <ActiveSessionCard
          key={session.id}
          session={session}
          profile={profiles[session.userId]}
        />
      ))}
    </div>
  );
}

export function CommunitySessionsPagination({
  page,
  hasNextPage,
  buildPageUrl,
}: {
  page: number;
  hasNextPage: boolean;
  buildPageUrl: (page: number) => string;
}) {
  return (
    <nav
      aria-label="Community sessions pagination"
      className="flex w-full flex-row items-center justify-between gap-3 border-t pt-4"
    >
      {page <= 1 ? (
        <Button
          disabled
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 px-4 text-sm sm:min-h-10"
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          <span>Previous</span>
        </Button>
      ) : (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 touch-manipulation px-4 text-sm sm:min-h-10"
        >
          <Link to={buildPageUrl(page - 1)}>
            <ChevronLeft className="mr-1 h-4 w-4" />
            <span>Previous</span>
          </Link>
        </Button>
      )}

      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-muted-foreground">
        Page {page}
      </span>

      {!hasNextPage ? (
        <Button
          disabled
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 px-4 text-sm sm:min-h-10"
        >
          <span>Next</span>
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      ) : (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 touch-manipulation px-4 text-sm sm:min-h-10"
        >
          <Link to={buildPageUrl(page + 1)}>
            <span>Next</span>
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      )}
    </nav>
  );
}

export default CommunitySessionsPage;
