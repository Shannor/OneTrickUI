import {
  ChevronLeft,
  ChevronRight,
  PlusIcon,
  StopCircleIcon,
} from 'lucide-react';
import { Link, useFetcher, useLocation, useNavigate } from 'react-router';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { getRequestLogger } from '~/.server/logger';
import { loadPlayerGoals } from '~/.server/player-goals';
import { type Session, getUserSessions } from '~/api';
import { Empty } from '~/components/empty';
import { LoadingButton } from '~/components/loading-button';
import { PlayerGoals } from '~/components/player-goals';
import { SessionCard } from '~/components/session-card';
import { StartSessionDialog } from '~/components/start-session-dialog';
import { Button } from '~/components/ui/button';
import { useNavigationState, useProfileData } from '~/hooks/use-route-loaders';
import {
  clampSessionCount,
  parsePositivePage,
  sanitizeSearchParams,
} from '~/lib/query-params';
import { cn, getSiteOrigin } from '~/lib/utils';

import type { Route } from './+types/sessions';

const SESSIONS_PAGE_SIZE = clampSessionCount(10);

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  let page = 1;
  try {
    const url = new URL(request.url);
    const searchParams = sanitizeSearchParams(url.searchParams);
    page = parsePositivePage(searchParams.get('page'));
  } catch {
    page = 1;
  }
  const apiPage = BigInt(page - 1);
  const { characterId, id } = params;
  log.set({
    route: 'routes/sessions',
    sessions: { userId: id, characterId, page },
  });

  const [res, currentRes] = await Promise.all([
    getUserSessions({
      path: {
        userId: id,
      },
      query: {
        count: BigInt(SESSIONS_PAGE_SIZE),
        page: apiPage,
        characterId,
        status: 'complete',
      },
    }),
    getUserSessions({
      path: {
        userId: id,
      },
      query: {
        count: BigInt(1),
        page: BigInt(0),
        characterId,
        status: 'pending',
      },
    }),
  ]);
  if (!res.data) {
    optOutPublicCache(context);
    return {
      data: [],
      page,
      current: undefined,
    };
  }

  const current = currentRes.data?.at(0);
  if (current) {
    optOutPublicCache(context);
  } else {
    markPublicCacheable(context);
  }

  return {
    data: res.data,
    goals: loadPlayerGoals(request, id, characterId),
    current,
    page,
    characterId,
  };
}

export function Sessions({ params, loaderData }: Route.ComponentProps) {
  const { type, profile } = useProfileData();
  const { characterId, id: userId } = params;
  const { data, current, page } = loaderData;
  const isOwner = type === 'owner';
  const navigate = useNavigate();
  const location = useLocation();
  const { isSameRoute: isUpdating } = useNavigationState();
  const { state, Form } = useFetcher();
  const isSubmitting = state === 'submitting';
  const hasCurrentSession = Boolean(current?.id);

  const origin = getSiteOrigin();
  const headingTitle = isOwner
    ? 'My Sessions'
    : `${profile?.displayName ?? 'Guardian'}'s Sessions`;
  const pageTitle = `${headingTitle} | 1 Trick`;
  const pageDescription = `View and manage ${profile?.displayName ?? 'Guardian'}'s Destiny 2 PvP sessions on 1 Trick.`;
  const canonicalUrl =
    userId && characterId
      ? `https://d2onetrick.com/profile/${userId}/c/${characterId}/sessions`
      : '';

  return (
    <div className="flex w-full max-w-full flex-col gap-8 overflow-hidden">
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:type" content="website" />
      {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
      <meta property="og:image" content={`${origin}/og-image.png`} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={`${origin}/twitter-image.png`} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
      <div className="flex flex-col justify-between gap-4 border-b pb-4 md:flex-row md:items-center">
        <div className="flex flex-col">
          <h1 className="scroll-m-20 text-3xl font-normal tracking-wide first:mt-0 sm:text-4xl">
            {headingTitle}
          </h1>
        </div>
        {isOwner && (
          <div className="flex flex-row gap-4">
            {hasCurrentSession ? (
              <Form
                method="post"
                action="/action/end-session"
                className="w-full"
              >
                <input type="hidden" name="characterId" value={characterId} />
                <input type="hidden" name="sessionId" value={current?.id} />
                <LoadingButton
                  type="submit"
                  variant="outline"
                  disabled={!characterId || isSubmitting}
                  isLoading={isSubmitting}
                  className={cn('w-full lg:w-auto')}
                >
                  <StopCircleIcon className="h-4 w-4" />
                  Stop Session
                </LoadingButton>
              </Form>
            ) : (
              <StartSessionDialog
                characterId={characterId}
                userId={userId}
                triggerLabel="Start Session"
                triggerIcon={<PlusIcon className="h-4 w-4" />}
                triggerClassName="w-full lg:w-auto"
                disabled={!characterId || isSubmitting}
                isLoading={isSubmitting}
              />
            )}
          </div>
        )}
      </div>
      <PlayerGoals
        type={type}
        goals={loaderData.goals}
        userId={userId}
        characterId={characterId}
        activeSessionId={current?.id}
      />
      <CurrentSession
        data={current}
        onClick={() => navigate(`${current?.id}`)}
      />
      <div>
        {data.length === 0 && (
          <Empty
            title={current ? 'No Completed Sessions' : 'No Sessions'}
            description={
              current
                ? 'Finish your current session to see your completed sessions here.'
                : 'Start your first session to track activities automatically'
            }
          >
            {!current && isOwner && (
              <StartSessionDialog
                characterId={characterId}
                userId={userId}
                triggerLabel="Start First Session"
                triggerIcon={<PlusIcon className="h-4 w-4" />}
                triggerClassName="mt-8 w-full"
                disabled={!characterId || isSubmitting}
                isLoading={isSubmitting}
              />
            )}
          </Empty>
        )}
      </div>

      <div
        aria-busy={isUpdating}
        className={cn(
          'grid grid-cols-1 gap-4 transition-opacity duration-150 md:grid-cols-1',
          isUpdating && 'opacity-60',
        )}
      >
        {data
          .sort(
            (a, b) =>
              new Date(b.completedAt ?? a.startedAt).getTime() -
              new Date(a.completedAt ?? a.startedAt).getTime(),
          )
          .map((session) => (
            <SessionCard
              key={session.id}
              onClick={() => navigate(`${session.id}`)}
              session={session}
            />
          ))}
      </div>
      <div className="flex w-full flex-row items-center justify-between gap-3 sm:w-auto sm:self-end">
        {page <= 1 ? (
          <Button
            disabled
            variant="outline"
            size="sm"
            className="min-h-11 touch-manipulation sm:h-10 sm:min-h-0 sm:px-4 sm:py-2"
          >
            <ChevronLeft />
            <span>Previous</span>
          </Button>
        ) : (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-11 touch-manipulation sm:h-10 sm:min-h-0 sm:px-4 sm:py-2"
          >
            <Link to={page - 1 === 1 ? location.pathname : `?page=${page - 1}`}>
              <ChevronLeft />
              <span>Previous</span>
            </Link>
          </Button>
        )}
        {data.length === SESSIONS_PAGE_SIZE ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-11 touch-manipulation sm:h-10 sm:min-h-0 sm:px-4 sm:py-2"
          >
            <Link to={`?page=${page + 1}`}>
              <span>Next</span>
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button
            disabled
            variant="outline"
            size="sm"
            className="min-h-11 touch-manipulation sm:h-10 sm:min-h-0 sm:px-4 sm:py-2"
          >
            <span>Next</span>
            <ChevronRight />
          </Button>
        )}
      </div>
    </div>
  );
}

function CurrentSession({
  data,
  onClick,
}: {
  data?: Session;
  onClick: () => void;
}) {
  if (!data) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-primary">
        Active Session
      </h3>
      <SessionCard session={data} onClick={onClick} />
    </div>
  );
}

export default Sessions;
