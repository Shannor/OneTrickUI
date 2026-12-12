import { RadioIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger, runWithForkedLogger } from '~/.server/logger';
import { loadPlayerGoals } from '~/.server/player-goals';
import { getBestPerformingLoadouts, getUserSessions } from '~/api';
import { Empty } from '~/components/empty';
import {
  DirectSessionStartForm,
  OverviewHeader,
  RecentFormPulse,
} from '~/components/overview-pulse';
import { PlayerGoals } from '~/components/player-goals';
import { SessionCard } from '~/components/session-card';
import {
  EMPTY_TOP_LOADOUTS,
  type TopLoadoutsResult,
  TopLoadoutsSection,
} from '~/components/top-loadouts-section';
import { Button } from '~/components/ui/button';
import { slimSnapshotForCard } from '~/hooks/use-loadout';
import { useProfileData } from '~/hooks/use-route-loaders';
import { clampSessionCount } from '~/lib/query-params';
import { getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/home';

const HOME_SESSIONS_COUNT = clampSessionCount(5);

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { characterId, id } = params;
  log.set({ route: 'routes/home', home: { userId: id, characterId } });

  const loadoutsPromise: Promise<TopLoadoutsResult> = runWithForkedLogger(
    log,
    'home.top_loadouts',
    async (streamLog) => {
      streamLog.set({ home: { userId: id, characterId } });
      try {
        const res = await getBestPerformingLoadouts({
          query: {
            characterId,
            userId: id,
            gameMode: 'allGameModes',
            count: 3,
            minimumGames: 10,
          },
        });
        if (res.error) {
          streamLog.error('Failed to fetch top loadouts in home loader', {
            home: { userId: id, characterId, error: res.error },
          });
          return {
            data: EMPTY_TOP_LOADOUTS,
            error: 'Failed to load top loadouts',
          };
        }

        const rawData = res.data ?? EMPTY_TOP_LOADOUTS;
        const slimmedItems = (rawData.items ?? []).map(slimSnapshotForCard);
        streamLog.set({
          home: {
            userId: id,
            characterId,
            topLoadoutCount: slimmedItems.length,
          },
        });
        return {
          data: {
            ...rawData,
            items: slimmedItems,
          },
          error: undefined,
        };
      } catch (e) {
        streamLog.error(e instanceof Error ? e : String(e), {
          home: { userId: id, characterId },
        });
        return {
          data: EMPTY_TOP_LOADOUTS,
          error: 'Failed to load top loadouts',
        };
      }
    },
  );

  try {
    const sessionsRes = await getUserSessions({
      path: {
        userId: id,
      },
      query: {
        count: BigInt(HOME_SESSIONS_COUNT),
        page: BigInt(0),
        characterId,
      },
    });

    if (sessionsRes.error) {
      optOutPublicCache(context);
      log.error('Failed to fetch user sessions in home loader', {
        home: { userId: id, characterId, error: sessionsRes.error },
      });
      return {
        sessions: [],
        loadouts: {
          data: EMPTY_TOP_LOADOUTS,
          error: undefined,
        } as TopLoadoutsResult | Promise<TopLoadoutsResult>,
        error: 'Failed to load home page data',
      };
    }

    const sessions = sessionsRes.data ?? [];
    const hasActiveSession = sessions.some((s) => s.status === 'pending');
    if (hasActiveSession) {
      optOutPublicCache(context);
    } else {
      markPublicCacheable(context);
    }

    return {
      sessions,
      goals: loadPlayerGoals(request, id, characterId),
      loadouts: loadoutsPromise as
        TopLoadoutsResult | Promise<TopLoadoutsResult>,
      error: undefined,
    };
  } catch (e) {
    optOutPublicCache(context);
    log.error(e instanceof Error ? e : String(e), {
      home: { userId: id, characterId },
    });
    return {
      sessions: [],
      loadouts: {
        data: EMPTY_TOP_LOADOUTS,
        error: undefined,
      } as TopLoadoutsResult | Promise<TopLoadoutsResult>,
      error: 'Failed to load home page data',
    };
  }
}

export function Home({ loaderData, params }: Route.ComponentProps) {
  const navigate = useNavigate();
  const routeParams = useParams();
  const data = useProfileData();
  const {
    sessions = [],
    goals,
    loadouts = { data: EMPTY_TOP_LOADOUTS, error: undefined },
    error,
  } = loaderData ?? {};
  const resolvedUserId = params?.id ?? routeParams.id;
  const resolvedCharacterId = params?.characterId ?? routeParams.characterId;

  if (!data) {
    return (
      <div>
        <title>Overview | 1 Trick</title>
        <meta
          name="description"
          content="View Destiny 2 PvP sessions and top loadouts on 1 Trick."
        />
        Loading...
      </div>
    );
  }

  if (error) {
    return (
      <>
        <title>Overview | 1 Trick</title>
        <meta
          name="description"
          content="View Destiny 2 PvP sessions and top loadouts on 1 Trick."
        />
        <Empty
          title="Unexpected Error"
          description="Failed to load home page"
        />
      </>
    );
  }

  if (data.type === 'error') {
    return (
      <>
        <title>Profile Not Found | 1 Trick</title>
        <meta
          name="description"
          content="Unable to load Guardian profile on 1 Trick."
        />
      </>
    );
  }

  if (data.type === 'viewer' || data.type === 'owner') {
    const { profile, type, character } = data;
    const isOwner = type === 'owner';
    const characterId = resolvedCharacterId ?? character?.id;
    const userId = resolvedUserId ?? profile.id;

    const activeSession = sessions.find((s) => s.status === 'pending');

    const origin = getSiteOrigin();
    const pageTitle = `${profile.displayName} - ${character?.class ?? 'Home'} | 1 Trick`;
    const pageDescription = `View ${profile.displayName}'s Destiny 2 PvP overview, sessions, and top loadouts on 1 Trick.`;
    const canonicalUrl =
      userId && characterId
        ? `https://d2onetrick.com/profile/${userId}/c/${characterId}`
        : '';
    const shareImageUrl = character?.emblemBackgroundURL
      ? character.emblemBackgroundURL.startsWith('http')
        ? character.emblemBackgroundURL
        : `https://www.bungie.net${character.emblemBackgroundURL}`
      : `${origin}/og-image.png`;

    return (
      <div>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:type" content="website" />
        {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
        <meta property="og:image" content={shareImageUrl} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={pageDescription} />
        <meta name="twitter:image" content={shareImageUrl} />
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        <div className="flex flex-col gap-8">
          <OverviewHeader
            profile={profile}
            character={character}
            isOwner={isOwner}
            activeSession={activeSession}
            hasSessions={sessions.length > 0}
            characterId={characterId}
            userId={userId}
          />

          {userId && characterId && (
            <PlayerGoals
              type={type}
              goals={goals}
              userId={userId}
              characterId={characterId}
              activeSessionId={activeSession?.id}
            />
          )}

          <RecentFormPulse
            sessions={sessions}
            onSelectSession={(sessionId) =>
              navigate(
                userId && characterId
                  ? `/profile/${userId}/c/${characterId}/sessions/${sessionId}`
                  : `sessions/${sessionId}`,
              )
            }
          />

          {(activeSession || sessions.length === 0) && (
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="scroll-m-20 text-2xl font-bold tracking-wide">
                  {activeSession ? 'Active Session' : 'Sessions'}
                </h3>
                {sessions.length > 0 && (
                  <Link
                    to={
                      userId && characterId
                        ? `/profile/${userId}/c/${characterId}/sessions`
                        : 'sessions'
                    }
                    className="inline-flex min-h-11 shrink-0 touch-manipulation items-center whitespace-nowrap text-sm font-medium text-primary hover:underline sm:min-h-0"
                  >
                    View all sessions
                  </Link>
                )}
              </div>

              {activeSession ? (
                <div className="grid grid-cols-1 gap-4">
                  <SessionCard
                    key={activeSession.id}
                    onClick={() =>
                      navigate(
                        userId && characterId
                          ? `/profile/${userId}/c/${characterId}/sessions/${activeSession.id}`
                          : `sessions/${activeSession.id}`,
                      )
                    }
                    session={activeSession}
                  />
                </div>
              ) : (
                <Empty
                  icon={
                    <RadioIcon className="h-12 w-12 self-center text-muted-foreground/60" />
                  }
                  title="No Sessions Recorded"
                  description={
                    isOwner
                      ? 'Start a live tracking session before queueing into the Crucible to automatically track matches and loadout snapshots.'
                      : 'This Guardian has not recorded any Crucible sessions on this character yet.'
                  }
                >
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {isOwner && (
                      <DirectSessionStartForm
                        characterId={characterId}
                        userId={userId}
                        label="Start First Session"
                      />
                    )}
                    <Button asChild variant={isOwner ? 'outline' : 'default'}>
                      <Link to="/sessions">Browse Community Sessions</Link>
                    </Button>
                  </div>
                </Empty>
              )}
            </section>
          )}

          <TopLoadoutsSection
            loadouts={loadouts}
            isOwner={isOwner}
            hasSessions={sessions.length > 0}
            userId={userId}
            characterId={characterId}
            onSelectLoadout={(snapshotId) =>
              navigate(
                userId && characterId
                  ? `/profile/${userId}/c/${characterId}/loadouts/${snapshotId}`
                  : `loadouts/${snapshotId}`,
              )
            }
          />
        </div>
      </div>
    );
  }

  return null;
}

export default Home;
