import { log } from 'evlog';
import { Info } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  NavLink,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLocation,
  useRevalidator,
} from 'react-router';
import { getAuth } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getFireteamData } from '~/.server/fireteam';
import { getRequestLogger } from '~/.server/logger';
import { loadPlayerGoals } from '~/.server/player-goals';
import { type Session as SessionData, getSessionDetail } from '~/api';
import { Empty } from '~/components/empty';
import { PlayerGoals } from '~/components/player-goals';
import { SessionCompanionsBar } from '~/components/session-companions';
import { SessionDate } from '~/components/session-date';
import { SessionHeaderActions } from '~/components/session-header-actions';
import { SessionMatchFilters } from '~/components/session-match-filters';
import { SessionOverview } from '~/components/session-overview';
import { SessionUpdateForm } from '~/components/session-update-form';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs';
import {
  useNavigationState,
  useProfileData,
  useRootData,
} from '~/hooks/use-route-loaders';
import { useSessionCompanionFilter } from '~/hooks/use-session-companion-filter';
import { subscribeToDocument } from '~/lib/firebaseConfig';
import {
  generateMatchSeries,
  sessionMatchesToTelemetry,
  summarizeMatchSamples,
  timeWindowToCustom,
} from '~/lib/metrics';
import { getSessionMatchKillBreakdown } from '~/lib/session-kill-share';
import { cn } from '~/lib/utils';

import type { Route } from './+types/session';

export const SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS = 300;

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const { sessionId, id, characterId } = params;
  log.set({
    route: 'routes/session',
    session: { id: sessionId, userId: id, characterId },
  });
  const { data: detail } = await getSessionDetail({ path: { sessionId } });

  if (!detail) {
    optOutPublicCache(context);
    return {
      session: undefined,
      matches: undefined,
      participants: undefined,
      weaponMetadata: undefined,
      loadouts: undefined,
      companionLoadouts: undefined,
      path: undefined,
      error: 'Session Not Found',
    };
  }

  const { session } = detail;
  const isCompFinalizing =
    session.status === 'complete' &&
    Boolean(session.compTracking?.enabled) &&
    Boolean(session.compTracking?.start) &&
    !session.compTracking?.end;

  if (session.status === 'complete' && !isCompFinalizing) {
    markPublicCacheable(context);
  } else {
    optOutPublicCache(context);
  }

  const sharablePath = `profile/${id}/c/${characterId}/sessions/${sessionId}`;
  const devOrigin = request
    ? new URL(request.url).origin
    : 'http://localhost:5173';
  const path =
    process.env.NODE_ENV === 'development'
      ? `${devOrigin}/${sharablePath}`
      : `https://d2onetrick.com/${sharablePath}`;
  let isFireteamMember = false;
  if (
    session.status === 'pending' &&
    !session.compTracking?.enabled &&
    request
  ) {
    const auth = await getAuth(request);
    if (auth && auth.id !== session.userId) {
      const response = await getFireteamData(request);
      isFireteamMember =
        response.fireteam?.some((member) => member.id === session.userId) ??
        false;
    }
  }

  return {
    ...detail,
    error: undefined,
    path,
    isFireteamMember,
    goals:
      session.status === 'complete' &&
      session.userId === id &&
      session.characterId === characterId
        ? loadPlayerGoals(request, id, characterId)
        : undefined,
  };
}

export function shouldRevalidate({
  currentParams,
  nextParams,
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== 'GET') {
    return defaultShouldRevalidate;
  }
  if (currentParams.sessionId !== nextParams.sessionId) {
    return true;
  }
  if (currentUrl.href === nextUrl.href) {
    return defaultShouldRevalidate;
  }
  return false;
}

type FirestoreSessionData = SessionData & {
  lastSeenActivityId?: string | null;
};

export function Session({ loaderData, params }: Route.ComponentProps) {
  const { profile, type } = useProfileData();
  const { isSubTab: isSwitchingTab } = useNavigationState();
  const { session, matches, participants, error, path } = loaderData;
  const { characterId } = params;
  const isOwner = type === 'owner';
  const env = useRootData()?.ENV;
  const databaseId = env?.FIRESTORE_DATABASE_ID;
  const previewConfig = env?.PREVIEW_FIREBASE_CONFIG;
  const firestoreConfigured =
    !env?.PREVIEW_BRANCH ||
    Boolean(previewConfig && databaseId && databaseId !== '(default)');
  const revalidator = useRevalidator();
  const location = useLocation();

  const currentTab = useMemo(() => {
    const tabPatterns = {
      metrics: /\/metrics\/?$/,
      loadouts: /\/loadouts\/?$/,
      games: /.*/,
    };

    return (
      Object.entries(tabPatterns).find(([, pattern]) =>
        pattern.test(location.pathname),
      )?.[0] ?? 'games'
    );
  }, [location.pathname]);

  const showCompanionsBar = currentTab === 'games' || currentTab === 'metrics';

  const matchSeries = useMemo(() => {
    const telemetry = sessionMatchesToTelemetry(matches ?? []);
    if (telemetry.length === 0) return undefined;
    return generateMatchSeries(
      telemetry,
      timeWindowToCustom('all-time', telemetry),
    );
  }, [matches]);
  const sessionSummary = matchSeries?.summary;

  const companionFilter = useSessionCompanionFilter({
    session,
    matches,
    loadouts: loaderData.loadouts,
    participants,
  });
  const {
    companions,
    selectedUserIds,
    excludedUserIds,
    filteredMatches,
    hasActiveFilter,
    hasModeOrLoadoutFilter,
    filterSearch,
    toggleCompanion: handleToggleCompanion,
    clearFilters: handleClearFilters,
  } = companionFilter;

  const isFiltered = hasActiveFilter || hasModeOrLoadoutFilter;
  const killsAndBreakdown = useMemo(() => {
    const kills = isFiltered
      ? summarizeMatchSamples(sessionMatchesToTelemetry(filteredMatches)).kills
      : sessionSummary?.kills;
    return {
      kills,
      killBreakdown: getSessionMatchKillBreakdown(
        filteredMatches,
        loaderData.weaponMetadata,
        isFiltered ? undefined : session?.summary,
      ),
    };
  }, [
    filteredMatches,
    isFiltered,
    loaderData.weaponMetadata,
    session?.summary,
    sessionSummary?.kills,
  ]);

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const revalidatorRef = useRef(revalidator);
  useEffect(() => {
    revalidatorRef.current = revalidator;
  }, [revalidator]);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWhileBusyRef = useRef(false);
  const pendingInitialRef = useRef(false);

  const sessionId = session?.id;
  const sessionStatus = session?.status;
  const isCompFinalizing =
    sessionStatus === 'complete' &&
    Boolean(session?.compTracking?.enabled) &&
    Boolean(session?.compTracking?.start) &&
    !session?.compTracking?.end;
  const shouldSubscribe =
    Boolean(sessionId) && (sessionStatus === 'pending' || isCompFinalizing);

  const scheduleRevalidate = useCallback((initial: boolean) => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
    }
    pendingInitialRef.current = initial;
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const currentRevalidator = revalidatorRef.current;
      if (currentRevalidator.state !== 'idle') {
        pendingWhileBusyRef.current = true;
        return;
      }
      pendingWhileBusyRef.current = false;
      const isInitialTrigger = pendingInitialRef.current;
      currentRevalidator
        .revalidate()
        .then(() =>
          log.debug({
            action: 'firestore.revalidated',
            message: isInitialTrigger
              ? 'Firestore session snapshot revalidated (initial)'
              : 'Firestore session snapshot revalidated',
            initial: isInitialTrigger,
          }),
        )
        .catch((err) => {
          log.error({
            action: 'firestore.revalidate',
            message: isInitialTrigger
              ? 'Failed to revalidate on initial firestore snapshot'
              : 'Failed to revalidate on firestore update',
            initial: isInitialTrigger,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }, SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    if (!sessionId || !shouldSubscribe || !firestoreConfigured) {
      return;
    }

    let isInitial = true;

    const unsubscribe = subscribeToDocument<FirestoreSessionData>(
      'sessions',
      sessionId,
      {
        databaseId,
        previewConfig,
        onData: (newData) => {
          if (!newData) return;

          if (isInitial) {
            isInitial = false;
            const current = sessionRef.current as
              FirestoreSessionData | undefined;
            const currentCount = current?.aggregateIds?.length ?? 0;
            const newCount = newData.aggregateIds?.length ?? 0;
            const statusChanged = newData.status !== current?.status;
            const activityChanged =
              Boolean(newData.lastSeenActivityId) &&
              newData.lastSeenActivityId !== current?.lastSeenActivityId;
            const compFinalized =
              Boolean(newData.compTracking?.end) && !current?.compTracking?.end;

            if (
              statusChanged ||
              newCount !== currentCount ||
              activityChanged ||
              compFinalized ||
              newData.compTracking?.enabled !== current?.compTracking?.enabled
            ) {
              scheduleRevalidate(true);
            }
            return;
          }

          scheduleRevalidate(false);
        },
        onError: (error) => {
          log.error({
            action: 'firestore.snapshot_error',
            message: 'Firestore session onSnapshot error',
            error: error instanceof Error ? error.message : String(error),
          });
        },
      },
    );

    return () => {
      unsubscribe();
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingWhileBusyRef.current = false;
    };
  }, [
    databaseId,
    firestoreConfigured,
    previewConfig,
    sessionId,
    shouldSubscribe,
    scheduleRevalidate,
  ]);

  useEffect(() => {
    if (revalidator.state === 'idle' && pendingWhileBusyRef.current) {
      pendingWhileBusyRef.current = false;
      scheduleRevalidate(false);
    }
  }, [revalidator.state, scheduleRevalidate]);

  if (!session) {
    return (
      <div className="flex flex-col gap-4">
        <title>Session Not Found | 1 Trick</title>
        <meta
          name="description"
          content="We couldn't load this session on 1 Trick."
        />
        <Empty
          title="No Session Found"
          description="Error loading this session. Please try again later."
        />
      </div>
    );
  }

  if (error) {
    log.error({
      action: 'session.loader_error',
      message: 'Session loader error',
      error,
    });
    return (
      <div>
        <title>Error Loading Session | 1 Trick</title>
        <meta
          name="description"
          content="Error loading this session on 1 Trick."
        />
        <Empty
          title="Error loading Session"
          description="Error loading this session. Please try again later."
        />
      </div>
    );
  }

  const isCurrent = session.status === 'pending';
  const gamesRecorded = session.aggregateIds?.length ?? 0;
  const showActiveNotice = isCurrent && gamesRecorded < 3;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full flex-col gap-4">
        {showActiveNotice && (
          <Alert
            data-status="active"
            className="border-primary/40 bg-primary/10 text-foreground dark:border-primary/30 dark:bg-primary/15"
          >
            <Info className="h-4 w-4 text-primary" />
            <AlertTitle className="font-semibold text-foreground">
              Session Active & Recording
            </AlertTitle>
            <AlertDescription className="text-xs text-foreground/80">
              Start playing Destiny 2 matches to automatically record your
              gameplay and stats. Tracking will automatically end after 2 hours
              of inactivity.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {isCurrent && <Badge className="animate-pulse">Active</Badge>}
            <SessionDate
              startedAt={session.startedAt}
              completedAt={session.completedAt}
              className="text-sm"
            />
          </div>

          <SessionHeaderActions
            isOwner={isOwner}
            isCurrent={isCurrent}
            canTrackComp={
              !session.compTracking?.enabled &&
              (isOwner || loaderData.isFireteamMember)
            }
            sessionId={session.id}
            sessionName={session.name}
            characterId={characterId}
            userId={profile?.id}
            shareUrl={path}
          />
        </div>

        {isOwner ? (
          <SessionUpdateForm
            sessionId={session.id}
            defaultName={session.name}
            defaultDescription={session.description}
          />
        ) : (
          <div className="flex w-full flex-col gap-2">
            <h2 className="font-sans text-2xl font-bold tracking-tight md:text-3xl">
              {session.name ?? ''}
            </h2>
            {session.description && (
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {session.description}
              </p>
            )}
          </div>
        )}

        <SessionOverview
          session={session}
          matchSeries={matchSeries}
          killsFiltered={isFiltered}
          {...killsAndBreakdown}
        />
        <PlayerGoals
          type={type}
          goals={loaderData.goals}
          userId={params.id}
          characterId={characterId}
          recap
        />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 sm:mt-8">
          <Tabs value={currentTab}>
            <TabsList>
              <TabsTrigger value="games" asChild>
                <NavLink to={`.${filterSearch}`} end prefetch="intent">
                  Games
                </NavLink>
              </TabsTrigger>
              <TabsTrigger value="metrics" asChild>
                <NavLink to={`metrics${filterSearch}`} prefetch="intent">
                  Metrics
                </NavLink>
              </TabsTrigger>
              <TabsTrigger value="loadouts" asChild>
                <NavLink to="loadouts" prefetch="intent">
                  Loadouts
                </NavLink>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {showCompanionsBar && matches && matches.length > 0 && (
            <SessionMatchFilters
              filters={companionFilter.matchFilters}
              loadouts={loaderData.loadouts}
            />
          )}
        </div>

        {showCompanionsBar && (
          <SessionCompanionsBar
            companions={companions}
            totalMatches={
              matches && matches.length > 0
                ? matches.length
                : (session.summary?.totalMatches ?? gamesRecorded)
            }
            filteredCount={
              matches && matches.length > 0 ? filteredMatches.length : undefined
            }
            selectedUserIds={selectedUserIds}
            excludedUserIds={excludedUserIds}
            onToggleCompanion={handleToggleCompanion}
            onClearFilters={handleClearFilters}
          />
        )}
      </div>
      <div
        aria-busy={isSwitchingTab}
        className={cn(
          'w-full overflow-x-hidden transition-opacity duration-150',
          isSwitchingTab && 'opacity-60',
        )}
      >
        <Outlet context={{ ...companionFilter, sessionSummary }} />
      </div>
    </div>
  );
}

export default Session;
