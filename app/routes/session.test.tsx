import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import { type ComponentProps, type ReactElement, useState } from 'react';
import {
  type Location,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  createRoutesStub,
  useLocation,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheControlContext } from '~/.server/cache-control';
import { type Session as SessionModel, getSessionDetail } from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';
import type { useProfileData } from '~/hooks/use-route-loaders';
import {
  type DocumentSubscriptionCallbacks,
  subscribeToDocument,
} from '~/lib/firebaseConfig';
import { apiOk, makeAuthResponse, makeProfile } from '~/test/api-helpers';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import {
  makeSession,
  makeSessionCompanion,
  makeSessionDetail,
  makeSessionMatch,
} from '~/test/session-fixtures';

import Session, {
  SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS,
  loader,
  shouldRevalidate,
} from './session';

vi.mock('~/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api')>()),
  getSessionDetail: vi.fn(),
}));

describe('session loader', () => {
  it.each([
    ['complete', undefined, true],
    ['pending', undefined, false],
    ['complete', { enabled: true, start: { points: 100 } }, false],
  ] as const)(
    'reads one compact detail and sets cache eligibility for %s',
    async (status, compTracking, cacheable) => {
      const cache = { publicEligible: false, optOut: false };
      const detail = makeSessionDetail({
        session: makeSession({
          id: 'session',
          userId: 'owner',
          characterId: 'char',
          status,
          compTracking,
          startedAt: new Date(),
          aggregateIds: [],
        }),
        matches: [makeSessionMatch()],
      });
      vi.mocked(getSessionDetail)
        .mockClear()
        .mockResolvedValueOnce(apiOk(detail));
      const context = makeRouterContext((ctx) => {
        ctx.set(cacheControlContext, cache);
      });
      const result = await loader(
        makeLoaderArgs({
          request:
            'https://d2onetrick.com/profile/owner/c/char/sessions/session',
          params: { id: 'owner', characterId: 'char', sessionId: 'session' },
          context,
        }),
      );

      expect(getSessionDetail).toHaveBeenCalledExactlyOnceWith({
        path: { sessionId: 'session' },
      });
      expect(result).toMatchObject(detail);
      expect(cache).toEqual({ publicEligible: cacheable, optOut: !cacheable });
    },
  );
});

vi.stubGlobal(
  'ResizeObserver',
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const mockRevalidate = vi.fn().mockResolvedValue(undefined);
let mockRevalidatorState: 'idle' | 'loading' = 'idle';

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useRevalidator: () => ({
      revalidate: mockRevalidate,
      state: mockRevalidatorState,
    }),
  };
});

const previewFirebaseConfig = {
  projectId: 'isolated-preview',
  apiKey: 'public-web-key',
  appId: '1:123:web:abc',
};

vi.mock('~/hooks/use-route-loaders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/hooks/use-route-loaders')>()),
  useRootData: () => ({
    ENV: {
      FIRESTORE_DATABASE_ID: 'sbx-ot-76',
      PREVIEW_BRANCH: 'ot-76',
      PREVIEW_FIREBASE_CONFIG: previewFirebaseConfig,
    },
  }),
  useNavigationState: () => ({
    scope: 'idle',
    isNavigating: false,
    isCrossRoute: false,
    isSameRoute: false,
    isSubTab: false,
    isScopedPending: false,
    nextLocation: undefined,
  }),
}));

vi.mock('~/lib/firebaseConfig', () => ({
  subscribeToDocument: vi.fn(() => vi.fn()),
}));

type SessionLoaderData = ComponentProps<typeof Session>['loaderData'];
type SessionLoadedData = Extract<SessionLoaderData, { error: undefined }>;
type ProfileLoaderData = Omit<
  ReturnType<typeof useProfileData>,
  'character' | 'isOwner'
>;

const profileLoaderData = {
  profile: makeProfile(),
  type: 'owner',
  isSignedIn: true,
  auth: makeAuthResponse(),
} satisfies ProfileLoaderData;

function makeSessionLoaderData(
  sessionOverrides: Partial<SessionModel>,
  overrides: Partial<SessionLoadedData> = {},
): SessionLoadedData {
  return {
    ...makeSessionDetail({
      session: makeSession({
        userId: 'user-1',
        characterId: 'char-1',
        startedAt: new Date(),
        ...sessionOverrides,
      }),
    }),
    error: undefined,
    path: 'http://localhost/test',
    isFireteamMember: false,
    ...overrides,
  };
}

function renderSessionRoute(
  loaderData: SessionLoaderData,
  options: {
    entry?: string;
    component?: typeof Session;
    profileData?: ProfileLoaderData;
    children?: Array<{
      index?: true;
      path?: string;
      element: ReactElement;
    }>;
  } = {},
) {
  let latestLocation: Location | undefined;
  const RouteComponent = options.component ?? Session;
  const profileData = options.profileData ?? profileLoaderData;

  function LocationTrackerLayout() {
    latestLocation = useLocation();
    return <Outlet />;
  }

  const childRoutes = options.children?.map((child) =>
    child.index
      ? { index: true as const, Component: () => child.element }
      : { path: child.path, Component: () => child.element },
  );

  const Stub = createRoutesStub([
    {
      id: 'routes/profile-state',
      loader: () => profileData,
      Component: LocationTrackerLayout,
      children: [
        {
          id: 'session',
          path: '/profile/:id/c/:characterId/sessions/:sessionId',
          loader: () => loaderData,
          Component: RouteComponent,
          children: childRoutes,
        },
      ],
    },
  ]);

  const sessionId = loaderData.session?.id ?? 'session-1';
  const entry =
    options.entry ?? `/profile/user-1/c/char-1/sessions/${sessionId}`;
  const hydrationData = {
    loaderData: {
      'routes/profile-state': profileData,
      session: loaderData,
    },
  };

  const renderResult = render(
    <TooltipProvider>
      <Stub initialEntries={[entry]} hydrationData={hydrationData} />
    </TooltipProvider>,
  );

  return {
    ...renderResult,
    Stub,
    entry,
    hydrationData,
    getLocation: () => latestLocation,
  };
}

describe('Session Page Route Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRevalidatorState = 'idle';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['user-1', 'Your 5-Game Avg'],
    ['another-user', '5-Game Avg'],
  ])(
    'uses the loaded session owner %s to choose chart copy',
    (userId, label) => {
      renderSessionRoute(
        makeSessionLoaderData(
          { userId, status: 'complete' },
          { matches: [makeSessionMatch()] },
        ),
      );

      expect(screen.getByText(label)).toBeInTheDocument();
    },
  );

  it('personalizes chart copy for the session owner on another player’s profile', () => {
    const profile = makeProfile({ id: 'another-user' });
    const auth = makeAuthResponse({ id: 'user-1' });

    renderSessionRoute(
      makeSessionLoaderData(
        { id: 'session-1', userId: auth.id, status: 'complete' },
        { matches: [makeSessionMatch()] },
      ),
      {
        entry: `/profile/${profile.id}/c/char-1/sessions/session-1`,
        profileData: { type: 'viewer', profile, auth, isSignedIn: true },
      },
    );

    expect(screen.getByText('Your 5-Game Avg')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete Session' }),
    ).not.toBeInTheDocument();
  });

  it('renders active recording banner with 2 hour auto-end notice when session status is pending', () => {
    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-123',
        name: 'Active Trial Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(screen.getByText('Session Active & Recording')).toBeInTheDocument();
    expect(
      screen.getByText(/start playing destiny 2 matches/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/after 2 hours of inactivity/i),
    ).toBeInTheDocument();
  });

  it('hides active recording banner when 3 or more games have been recorded', () => {
    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-123',
        name: 'Active Trial Session',
        status: 'pending',
        aggregateIds: ['game-1', 'game-2', 'game-3'],
      }),
    );

    expect(
      screen.queryByText('Session Active & Recording'),
    ).not.toBeInTheDocument();
  });

  it('subscribes to Firestore document updates when session status is pending', () => {
    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-live',
        name: 'Pending Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(subscribeToDocument).toHaveBeenCalledWith(
      'sessions',
      'session-live',
      expect.objectContaining({
        databaseId: 'sbx-ot-76',
        previewConfig: previewFirebaseConfig,
        onData: expect.any(Function),
        onError: expect.any(Function),
      }),
    );
  });

  it('does not subscribe to Firestore document updates when session status is complete', () => {
    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-done',
        name: 'Completed Session',
        status: 'complete',
        aggregateIds: ['game-1'],
      }),
    );

    expect(subscribeToDocument).not.toHaveBeenCalled();
  });

  it('keeps Firestore subscription active for a completed session while compTracking.end is finalizing', () => {
    vi.useFakeTimers();
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-comp-finalizing',
        name: 'Comp Run',
        status: 'complete',
        aggregateIds: ['game-1'],
        compTracking: {
          enabled: true,
          start: {
            divisionName: 'Platinum III',
            points: 5820,
            stepIndex: 21,
          },
        },
      }),
    );

    expect(subscribeToDocument).toHaveBeenCalledTimes(1);
    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-comp-finalizing',
      status: 'complete',
      aggregateIds: ['game-1'],
      compTracking: {
        enabled: true,
        start: { divisionName: 'Platinum III', points: 5820, stepIndex: 21 },
        end: { divisionName: 'Platinum II', points: 6045, stepIndex: 22 },
        pointDelta: 225,
      },
    });

    expect(mockRevalidate).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
  });

  it('revalidates when Firestore sends a subsequent real-time update', () => {
    vi.useFakeTimers();
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-fresh',
        name: 'Fresh Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-fresh',
      status: 'pending',
      aggregateIds: [],
    });
    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(mockRevalidate).not.toHaveBeenCalled();

    callbacks!.onData({
      id: 'session-fresh',
      status: 'pending',
      aggregateIds: ['new-aggregate-1'],
    });
    expect(mockRevalidate).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
  });

  it('revalidates on initial snapshot if Firestore data is already ahead of loaderData', () => {
    vi.useFakeTimers();
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-fresh',
        name: 'Fresh Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-fresh',
      status: 'pending',
      aggregateIds: ['already-recorded-game'],
    });

    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
  });

  it('coalesces rapid multi-field Firestore writes into a single debounced revalidation', () => {
    vi.useFakeTimers();
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-burst',
        name: 'Burst Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-burst',
      status: 'pending',
      aggregateIds: [],
    });

    callbacks!.onData({
      id: 'session-burst',
      status: 'pending',
      aggregateIds: ['game-1'],
    });
    act(() => {
      vi.advanceTimersByTime(50);
    });
    callbacks!.onData({
      id: 'session-burst',
      status: 'pending',
      aggregateIds: ['game-1'],
      lastSeenActivityId: 'act-1',
    });
    act(() => {
      vi.advanceTimersByTime(85);
    });
    callbacks!.onData({
      id: 'session-burst',
      status: 'pending',
      aggregateIds: ['game-1'],
      lastSeenActivityId: 'act-1',
      summary: { totalMatches: 1 },
    });

    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS - 1);
    });
    expect(mockRevalidate).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
  });

  it('cancels pending debounced revalidation timer on unmount', () => {
    vi.useFakeTimers();
    const mockUnsubscribe = vi.fn();
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return mockUnsubscribe;
      },
    );

    const { unmount } = renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-unmount',
        name: 'Unmount Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-unmount',
      status: 'pending',
      aggregateIds: ['game-1'],
    });

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS * 2);
    });
    expect(mockRevalidate).not.toHaveBeenCalled();
  });

  it('guards against overlapping revalidations while revalidator.state is loading and flushes once idle', () => {
    vi.useFakeTimers();
    mockRevalidatorState = 'loading';
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    let triggerRerender!: () => void;
    function SessionRevalidatorHarness(props: ComponentProps<typeof Session>) {
      const [, setTick] = useState(0);
      triggerRerender = () => setTick((t) => t + 1);
      return <Session {...props} />;
    }

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-busy',
        name: 'Busy Session',
        status: 'pending',
        aggregateIds: [],
      }),
      { component: SessionRevalidatorHarness },
    );

    expect(callbacks).toBeDefined();

    callbacks!.onData({
      id: 'session-busy',
      status: 'pending',
      aggregateIds: ['game-1'],
    });

    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(mockRevalidate).not.toHaveBeenCalled();

    mockRevalidatorState = 'idle';
    act(() => {
      triggerRerender();
    });

    act(() => {
      vi.advanceTimersByTime(SESSION_SNAPSHOT_REVALIDATE_DEBOUNCE_MS);
    });
    expect(subscribeToDocument).toHaveBeenCalledTimes(1);
    expect(mockRevalidate).toHaveBeenCalledTimes(1);
  });

  it('handles Firestore subscription errors gracefully without throwing', () => {
    let callbacks: DocumentSubscriptionCallbacks<unknown> | undefined;
    vi.mocked(subscribeToDocument).mockImplementationOnce(
      (_collection, _docId, cbs) => {
        callbacks = cbs as DocumentSubscriptionCallbacks<unknown>;
        return vi.fn();
      },
    );

    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-fresh',
        name: 'Fresh Session',
        status: 'pending',
        aggregateIds: [],
      }),
    );

    expect(callbacks?.onError).toBeDefined();
    expect(() => {
      callbacks!.onError!(new Error('Connection lost'));
    }).not.toThrow();
  });

  it('does not render a parent <title> when session is loaded so child route <title> in <Outlet /> is the first title in document.head', () => {
    renderSessionRoute(
      makeSessionLoaderData(
        {
          id: 'session-done',
          name: 'Weekend Trials',
          status: 'complete',
          aggregateIds: ['game-1'],
        },
        {
          path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/session-done',
        },
      ),
      {
        entry: '/profile/user-1/c/char-1/sessions/session-done/metrics',
        children: [
          {
            path: 'metrics',
            element: (
              <div>
                <title>Weekend Trials - Guardian Metrics | 1 Trick</title>
              </div>
            ),
          },
        ],
      },
    );

    const titles = Array.from(document.head.querySelectorAll('title')).map(
      (el) => el.textContent,
    );
    expect(titles).toEqual(['Weekend Trials - Guardian Metrics | 1 Trick']);
    expect(document.title).toBe('Weekend Trials - Guardian Metrics | 1 Trick');
  });

  it('keeps the Firestore listener alive across re-renders when revalidate callback is stable', () => {
    const unsubscribe = vi.fn();
    vi.mocked(subscribeToDocument).mockReturnValueOnce(unsubscribe);

    const loaderData = makeSessionLoaderData({
      id: 'session-stable',
      name: 'Pending Session',
      status: 'pending',
      aggregateIds: [],
    });

    const { rerender, Stub, entry, hydrationData } =
      renderSessionRoute(loaderData);

    expect(subscribeToDocument).toHaveBeenCalledTimes(1);

    rerender(
      <TooltipProvider>
        <Stub initialEntries={[entry]} hydrationData={hydrationData} />
      </TooltipProvider>,
    );

    expect(unsubscribe).not.toHaveBeenCalled();
    expect(subscribeToDocument).toHaveBeenCalledTimes(1);
  });

  it('renders solo sessions unchanged without empty fireteam companion chrome', () => {
    renderSessionRoute(
      makeSessionLoaderData({
        id: 'session-solo',
        name: 'Solo Grind',
        status: 'complete',
        aggregateIds: ['agg-1'],
        summary: {
          totalMatches: 1,
          companions: [],
        },
      }),
    );

    expect(
      screen.queryByRole('region', { name: /fireteam companions/i }),
    ).not.toBeInTheDocument();
  });

  it('renders companion pills below tabs on Games and Metrics, supports multi-teammate AND toggling, preserves filter on Games/Metrics tabs, and links to single and multi-session character swaps', async () => {
    const { getLocation } = renderSessionRoute(
      makeSessionLoaderData(
        {
          id: 'session-fireteam',
          name: 'Friday Trials',
          status: 'complete',
          aggregateIds: ['g1', 'g2', 'g3'],
          summary: {
            totalMatches: 3,
            companions: [
              {
                userId: 'user-tragic',
                displayName: 'Tragic',
                sharedMatches: 2,
                wins: 2,
                losses: 0,
                sessions: [
                  {
                    sessionId: 'sess-tragic-1',
                    characterId: 'char-tragic-titan',
                    class: 'Titan',
                    emblemUrl: '/img/tragic.jpg',
                    sharedMatches: 2,
                  },
                ],
              },
              {
                userId: 'user-swap',
                displayName: 'Swapper',
                sharedMatches: 2,
                wins: 1,
                losses: 1,
                sessions: [
                  {
                    sessionId: 'sess-swap-hunter',
                    characterId: 'char-swap-hunter',
                    class: 'Hunter',
                    sharedMatches: 1,
                  },
                  {
                    sessionId: 'sess-swap-warlock',
                    characterId: 'char-swap-warlock',
                    class: 'Warlock',
                    sharedMatches: 1,
                  },
                ],
              },
            ],
          },
        },
        {
          matches: [
            makeSessionMatch({
              id: 'g1',
              won: true,
              companions: [
                makeSessionCompanion('char-tragic-titan'),
                makeSessionCompanion('char-swap-hunter'),
              ],
            }),
            makeSessionMatch({
              id: 'g2',
              won: true,
              companions: [makeSessionCompanion('char-tragic-titan')],
            }),
            makeSessionMatch({
              id: 'g3',
              won: false,
              companions: [makeSessionCompanion('char-swap-warlock')],
            }),
          ],
          participants: {
            'char-tragic-titan': {
              userId: 'user-tragic',
              displayName: 'Tragic',
              characterId: 'char-tragic-titan',
              class: 'Titan',
            },
            'char-swap-hunter': {
              userId: 'user-swap',
              displayName: 'Swapper',
              characterId: 'char-swap-hunter',
              class: 'Hunter',
            },
            'char-swap-warlock': {
              userId: 'user-swap',
              displayName: 'Swapper',
              characterId: 'char-swap-warlock',
              class: 'Warlock',
            },
          },
        },
      ),
      {
        entry: '/profile/user-1/c/char-1/sessions/session-fireteam',
        children: [
          { index: true, element: <div>Games Tab</div> },
          { path: 'metrics', element: <div>Metrics Tab</div> },
          { path: 'loadouts', element: <div>Loadouts Tab</div> },
        ],
      },
    );

    const tragicToggle = screen.getByRole('button', { name: /tragic/i });
    const swapperToggle = screen.getByRole('button', {
      name: /swapper.*matches/i,
    });
    expect(tragicToggle).toHaveAttribute('data-filter-state', 'off');

    const tragicLink = screen.getByRole('link', {
      name: /view tragic's session \(titan\)/i,
    });
    expect(tragicLink).toHaveAttribute(
      'href',
      '/profile/user-tragic/c/char-tragic-titan/sessions/sess-tragic-1',
    );

    await act(async () => {
      tragicToggle.click();
    });

    expect(getLocation()?.search).toBe('?teammate=user-tragic');
    expect(tragicToggle).toHaveAttribute('data-filter-state', 'include');
    expect(screen.getByText('2 of 3')).toBeInTheDocument();

    await act(async () => {
      swapperToggle.click();
    });

    expect(getLocation()?.search).toBe('?teammate=user-tragic%2Cuser-swap');
    expect(swapperToggle).toHaveAttribute('data-filter-state', 'include');
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Tragic & Swapper')).toBeInTheDocument();

    expect(screen.getByRole('tab', { name: /^metrics$/i })).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/sessions/session-fireteam/metrics?teammate=user-tragic%2Cuser-swap',
    );
    expect(screen.getByRole('tab', { name: /^loadouts$/i })).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/sessions/session-fireteam/loadouts',
    );

    await act(async () => {
      screen
        .getByRole('button', { name: /view swapper's 2 sessions/i })
        .click();
    });

    expect(screen.getByRole('link', { name: /hunter/i })).toHaveAttribute(
      'href',
      '/profile/user-swap/c/char-swap-hunter/sessions/sess-swap-hunter',
    );
    expect(screen.getByRole('link', { name: /warlock/i })).toHaveAttribute(
      'href',
      '/profile/user-swap/c/char-swap-warlock/sessions/sess-swap-warlock',
    );

    await act(async () => {
      screen.getByRole('button', { name: /clear filter/i }).click();
    });
    expect(getLocation()?.search).toBe('');
  });

  it('shows the fireteam filter bar on Metrics and hides it on Loadouts', () => {
    const loaderData = makeSessionLoaderData({
      id: 'session-fireteam',
      name: 'Friday Trials',
      status: 'complete',
      aggregateIds: ['g1'],
      summary: {
        totalMatches: 1,
        companions: [
          {
            userId: 'user-tragic',
            displayName: 'Tragic',
            sharedMatches: 1,
            wins: 1,
            losses: 0,
            sessions: [
              {
                sessionId: 'sess-tragic-1',
                characterId: 'char-tragic-titan',
                class: 'Titan',
                sharedMatches: 1,
              },
            ],
          },
        ],
      },
    });

    const { unmount } = renderSessionRoute(loaderData, {
      entry: '/profile/user-1/c/char-1/sessions/session-fireteam/metrics',
      children: [
        { path: 'metrics', element: <div>Metrics Tab</div> },
        { path: 'loadouts', element: <div>Loadouts Tab</div> },
      ],
    });

    expect(
      screen.getByRole('region', { name: /fireteam companions/i }),
    ).toBeInTheDocument();
    unmount();

    renderSessionRoute(loaderData, {
      entry: '/profile/user-1/c/char-1/sessions/session-fireteam/loadouts',
      children: [{ path: 'loadouts', element: <div>Loadouts Tab</div> }],
    });

    expect(
      screen.queryByRole('region', { name: /fireteam companions/i }),
    ).not.toBeInTheDocument();
  });

  it('cycles companion pills Off -> Include -> Exclude -> Off and preserves combined filters across Games and Metrics tabs', async () => {
    const { getLocation } = renderSessionRoute(
      makeSessionLoaderData(
        {
          id: 'session-fireteam',
          name: 'Mixed Trials',
          status: 'complete',
          aggregateIds: ['g1', 'g2', 'g3'],
          summary: {
            totalMatches: 3,
            companions: [
              {
                userId: 'user-tragic',
                displayName: 'Tragic',
                sharedMatches: 2,
                wins: 2,
                losses: 0,
                sessions: [
                  {
                    sessionId: 'sess-tragic-1',
                    characterId: 'char-tragic-titan',
                    class: 'Titan',
                    sharedMatches: 2,
                  },
                ],
              },
              {
                userId: 'user-swap',
                displayName: 'Swapper',
                sharedMatches: 1,
                wins: 1,
                losses: 0,
                sessions: [
                  {
                    sessionId: 'sess-swap-hunter',
                    characterId: 'char-swap-hunter',
                    class: 'Hunter',
                    sharedMatches: 1,
                  },
                ],
              },
            ],
          },
        },
        {
          matches: [
            makeSessionMatch({
              id: 'g1',
              won: true,
              companions: [
                makeSessionCompanion('char-tragic-titan'),
                makeSessionCompanion('char-swap-hunter'),
              ],
            }),
            makeSessionMatch({
              id: 'g2',
              won: true,
              companions: [makeSessionCompanion('char-tragic-titan')],
            }),
            makeSessionMatch({ id: 'g3', won: false, companions: [] }),
          ],
          participants: {
            'char-tragic-titan': {
              userId: 'user-tragic',
              displayName: 'Tragic',
              characterId: 'char-tragic-titan',
              class: 'Titan',
            },
            'char-swap-hunter': {
              userId: 'user-swap',
              displayName: 'Swapper',
              characterId: 'char-swap-hunter',
              class: 'Hunter',
            },
          },
        },
      ),
      {
        entry: '/profile/user-1/c/char-1/sessions/session-fireteam',
        children: [
          { index: true, element: <div>Games Tab</div> },
          { path: 'metrics', element: <div>Metrics Tab</div> },
        ],
      },
    );

    const tragicToggle = screen.getByRole('button', { name: /tragic/i });
    const swapperToggle = screen.getByRole('button', { name: /swapper/i });

    await act(async () => {
      tragicToggle.click();
    });
    expect(getLocation()?.search).toBe('?teammate=user-tragic');
    expect(tragicToggle).toHaveAttribute('data-filter-state', 'include');

    await act(async () => {
      swapperToggle.click();
    });
    await act(async () => {
      swapperToggle.click();
    });
    expect(getLocation()?.search).toBe(
      '?teammate=user-tragic&excludeTeammate=user-swap',
    );
    expect(swapperToggle).toHaveAttribute('data-filter-state', 'exclude');
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^metrics$/i })).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/sessions/session-fireteam/metrics?teammate=user-tragic&excludeTeammate=user-swap',
    );

    await act(async () => {
      tragicToggle.click();
    });
    expect(getLocation()?.search).toBe(
      '?excludeTeammate=user-tragic%2Cuser-swap',
    );
    expect(tragicToggle).toHaveAttribute('data-filter-state', 'exclude');
    expect(screen.getByText('1 of 3')).toBeInTheDocument();

    await act(async () => {
      tragicToggle.click();
    });
    expect(getLocation()?.search).toBe('?excludeTeammate=user-swap');
    expect(tragicToggle).toHaveAttribute('data-filter-state', 'off');

    await act(async () => {
      screen.getByRole('button', { name: /clear filter/i }).click();
    });
    expect(getLocation()?.search).toBe('');
  });
});

describe('Session route shouldRevalidate', () => {
  const baseArgs = (
    overrides: Partial<ShouldRevalidateFunctionArgs>,
  ): ShouldRevalidateFunctionArgs =>
    ({
      currentParams: { sessionId: 'sess-1', id: 'u1', characterId: 'c1' },
      nextParams: { sessionId: 'sess-1', id: 'u1', characterId: 'c1' },
      currentUrl: new URL(
        'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1',
      ),
      nextUrl: new URL(
        'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1',
      ),
      formMethod: undefined,
      defaultShouldRevalidate: true,
      ...overrides,
    }) as ShouldRevalidateFunctionArgs;

  it('skips server revalidation when toggling ?teammate= search params or switching sub-tabs', () => {
    expect(
      shouldRevalidate(
        baseArgs({
          nextUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1?teammate=user-a',
          ),
        }),
      ),
    ).toBe(false);

    expect(
      shouldRevalidate(
        baseArgs({
          nextUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1?excludeTeammate=user-a',
          ),
        }),
      ),
    ).toBe(false);

    expect(
      shouldRevalidate(
        baseArgs({
          currentUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1/metrics?teammate=user-a',
          ),
          nextUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1/loadouts',
          ),
        }),
      ),
    ).toBe(false);
  });

  it('revalidates on cross-session navigation, non-GET mutations, and same-URL revalidator ticks', () => {
    expect(
      shouldRevalidate(
        baseArgs({
          nextParams: { sessionId: 'sess-2', id: 'u1', characterId: 'c1' },
          nextUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-2',
          ),
          defaultShouldRevalidate: false,
        }),
      ),
    ).toBe(true);

    expect(
      shouldRevalidate(
        baseArgs({
          formMethod: 'POST',
          nextUrl: new URL(
            'https://d2onetrick.com/profile/u1/c/c1/sessions/sess-1?teammate=user-a',
          ),
          defaultShouldRevalidate: true,
        }),
      ),
    ).toBe(true);

    expect(
      shouldRevalidate(
        baseArgs({
          defaultShouldRevalidate: true,
        }),
      ),
    ).toBe(true);
  });
});
