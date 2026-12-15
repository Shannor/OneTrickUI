import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createLogger } from 'evlog';
import { type ComponentProps, startTransition } from 'react';
import { Outlet, createRoutesStub, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheControlContext } from '~/.server/cache-control';
import { loggerContext } from '~/.server/logger';
import {
  type CharacterSnapshot,
  getBestPerformingLoadouts,
  getUserSessions,
} from '~/api';
import {
  EMPTY_TOP_LOADOUTS,
  type TopLoadoutsResult,
} from '~/components/top-loadouts-section';
import * as homeContext from '~/lib/home-context';
import {
  apiError,
  apiOk,
  makeCharacter,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeClassStat,
  makeItemProperties,
  makeItemSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';
import { makeCharacterGoals } from '~/test/telemetry-fixtures';

import Home, { loader } from './home';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockUseProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useProfileData: () => mockUseProfileData(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getUserSessions: vi.fn(),
    getBestPerformingLoadouts: vi.fn(),
  };
});

type HomeLoaderData = ComponentProps<typeof Home>['loaderData'];
type HomeLoadedData = Extract<HomeLoaderData, { error: undefined }>;

const pendingGoals = new Promise<undefined>(() => {});

function renderHomeRoute(
  loaderData: Omit<HomeLoadedData, 'goals'> & {
    goals?: HomeLoadedData['goals'];
  },
  entry = '/profile/user-1/c/char-1',
) {
  const fullLoaderData: HomeLoadedData = {
    goals: pendingGoals,
    ...loaderData,
  };
  const Stub = createRoutesStub([
    {
      id: 'home',
      path: '/profile/:id/c/:characterId',
      Component: Home,
    },
    {
      path: '/resources/home/:userId/:characterId/:section',
      loader: () => ({ section: 'unavailable' }),
    },
  ]);

  return render(
    <Stub
      initialEntries={[entry]}
      hydrationData={{ loaderData: { home: fullLoaderData } }}
    />,
  );
}

const emptyLoadoutsResult: TopLoadoutsResult = {
  data: EMPTY_TOP_LOADOUTS,
  error: undefined,
};

const mockTopSnapshot: CharacterSnapshot = makeSnapshot({
  id: 'snap-top-1',
  name: 'Void Rose Hunter',
  userId: 'user-1',
  characterId: 'char-1',
  hash: 'hash-top-1',
  createdAt: new Date('2025-02-01T00:00:00Z'),
  updatedAt: new Date('2025-02-01T00:00:00Z'),
  loadout: {},
});

describe('Home Page Route Loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts getBestPerformingLoadouts in parallel and returns immediately once getUserSessions resolves', async () => {
    const loadoutsDeferred =
      createDeferred<
        Awaited<ReturnType<typeof getBestPerformingLoadouts<false>>>
      >();
    const sessions = [makeSession({ id: 'session-1', name: 'Trials Run 1' })];

    vi.mocked(getBestPerformingLoadouts).mockReturnValueOnce(
      loadoutsDeferred.promise,
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(apiOk(sessions));

    const result = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(getBestPerformingLoadouts).toHaveBeenCalledTimes(1);
    expect(getUserSessions).toHaveBeenCalledTimes(1);
    expect(result.error).toBeUndefined();
    expect(result.sessions).toEqual(sessions);
    expect(result.loadouts).toBeInstanceOf(Promise);

    loadoutsDeferred.resolve(
      apiOk({
        items: [mockTopSnapshot],
        count: { 'snap-top-1': 12 },
        stats: {},
      }),
    );

    const resolvedLoadouts = await result.loadouts;
    expect(resolvedLoadouts.error).toBeUndefined();
    expect(resolvedLoadouts.data.items).toEqual([mockTopSnapshot]);
  });

  it('degrades only loadouts when getBestPerformingLoadouts returns an error or rejects', async () => {
    const sessions = [makeSession({ id: 'session-1', name: 'Trials Run 1' })];

    vi.mocked(getBestPerformingLoadouts).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'firestore timeout' })),
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(apiOk(sessions));

    const apiErrorRes = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(apiErrorRes.error).toBeUndefined();
    expect(apiErrorRes.sessions).toEqual(sessions);
    expect(await apiErrorRes.loadouts).toEqual({
      data: EMPTY_TOP_LOADOUTS,
      error: 'Failed to load top loadouts',
    });

    vi.mocked(getBestPerformingLoadouts).mockRejectedValueOnce(
      new Error('network error'),
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(apiOk(sessions));

    const rejectRes = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(rejectRes.error).toBeUndefined();
    expect(rejectRes.sessions).toEqual(sessions);
    expect(await rejectRes.loadouts).toEqual({
      data: EMPTY_TOP_LOADOUTS,
      error: 'Failed to load top loadouts',
    });
  });

  it('returns page-level error when getUserSessions fails', async () => {
    vi.mocked(getBestPerformingLoadouts).mockRejectedValueOnce(
      new Error('ignored secondary error'),
    );
    vi.mocked(getUserSessions).mockRejectedValueOnce(
      new Error('sessions failure'),
    );

    const result = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
      }),
    );

    expect(result.error).toBe('Failed to load home page data');
    expect(result.sessions).toEqual([]);
  });

  it('opts out of public cache when an active pending session exists and marks cacheable otherwise', async () => {
    vi.mocked(getBestPerformingLoadouts).mockResolvedValueOnce(
      apiOk(EMPTY_TOP_LOADOUTS),
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(
      apiOk([makeSession({ id: 'session-live', status: 'pending' })]),
    );

    const activeCacheState = { publicEligible: true, optOut: false };
    const activeContext = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, activeCacheState);
    });

    await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
        context: activeContext,
      }),
    );
    expect(activeCacheState.optOut).toBe(true);

    vi.mocked(getBestPerformingLoadouts).mockResolvedValueOnce(
      apiOk(EMPTY_TOP_LOADOUTS),
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(
      apiOk([makeSession({ id: 'session-done', status: 'complete' })]),
    );

    const completeCacheState = { publicEligible: false, optOut: false };
    const completeContext = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, completeCacheState);
    });

    await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
        context: completeContext,
      }),
    );
    expect(completeCacheState).toEqual({
      publicEligible: true,
      optOut: false,
    });
  });

  it('runs streamed top loadouts inside log.fork and slims snapshots via slimSnapshotForCard', async () => {
    const forkSpy = vi.fn(
      async (_label: string, fn: () => void | Promise<void>) => {
        await fn();
      },
    );
    const mockLog = createLogger();
    mockLog.fork = forkSpy;
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    const verboseSnapshot: CharacterSnapshot = makeSnapshot({
      ...mockTopSnapshot,
      stats: {
        mobility: makeClassStat({
          name: 'Mobility',
          value: 100,
          description: 'Verbose mobility description',
        }),
        power: makeClassStat({
          name: 'Power',
          value: 2010,
          description: 'Power level',
        }),
      },
      loadout: {
        '1498876634': makeItemSnapshot({
          itemHash: 1001n,
          name: 'Rose',
          bucketHash: 1498876634n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              name: 'Rose',
              itemHash: 1001n,
              bucketHash: 1498876634n,
              tierType: 5,
            }),
            sockets: [makeSocket({ plugHash: 999 })],
          }),
        }),
        '3448274439': makeItemSnapshot({
          itemHash: 2002n,
          name: 'Legendary Helmet',
          bucketHash: 3448274439n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              name: 'Legendary Helmet',
              itemHash: 2002n,
              bucketHash: 3448274439n,
              tierType: 5,
            }),
          }),
        }),
        '20886954': makeItemSnapshot({
          itemHash: 3003n,
          name: 'St0mp-EE5',
          bucketHash: 20886954n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              name: 'St0mp-EE5',
              itemHash: 3003n,
              bucketHash: 20886954n,
              tierType: 6,
            }),
          }),
        }),
      },
    });

    vi.mocked(getBestPerformingLoadouts).mockResolvedValueOnce(
      apiOk({
        items: [verboseSnapshot],
        count: { 'snap-top-1': 12 },
        stats: {},
      }),
    );
    vi.mocked(getUserSessions).mockResolvedValueOnce(
      apiOk([makeSession({ id: 'session-1', name: 'Trials Run 1' })]),
    );

    const result = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
        context,
      }),
    );

    expect(forkSpy).toHaveBeenCalledWith(
      'home.top_loadouts',
      expect.any(Function),
    );

    const resolved = await result.loadouts;
    const slimmed = resolved.data.items[0];
    expect(slimmed.loadout?.['1498876634']?.details?.baseInfo?.name).toBe(
      'Rose',
    );
    expect(slimmed.loadout?.['1498876634']?.details?.sockets).toEqual([]);
    expect(slimmed.loadout?.['3448274439']).toBeUndefined();
    expect(slimmed.loadout?.['20886954']?.details?.baseInfo?.name).toBe(
      'St0mp-EE5',
    );
    expect(slimmed.stats?.mobility?.description).toBe('');
    expect(slimmed.stats?.power).toBeUndefined();
  });
});

describe('Home Page Route Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const hunter = makeCharacter({ id: 'char-1', class: 'Hunter' });
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      profile: makeProfile({
        id: 'user-1',
        displayName: 'TestGuardian',
        characters: [hunter],
      }),
      character: hunter,
    });
  });

  it('refreshes cold starter goals after the baseline arrives without blocking Start Session', async () => {
    const baseline = createDeferred<homeContext.HomeContextResult>();
    const fetchContext = vi
      .spyOn(homeContext, 'fetchHomeContext')
      .mockImplementation((path) =>
        path.endsWith('/baseline')
          ? baseline.promise
          : Promise.resolve({ section: 'unavailable' }),
      );
    const pageLoader = vi
      .fn<() => HomeLoaderData>()
      .mockReturnValueOnce({
        sessions: [],
        loadouts: emptyLoadoutsResult,
        goals: Promise.resolve(
          makeCharacterGoals({
            goals: [],
            suggestions: [],
            needsTrackedMatches: true,
          }),
        ),
        error: undefined,
      })
      .mockReturnValue({
        sessions: [],
        loadouts: emptyLoadoutsResult,
        goals: Promise.resolve(
          makeCharacterGoals({
            goals: [],
            suggestions: [
              {
                type: 'rolling_kd',
                target: 1,
                window: 20,
                baselineValue: 0.88,
              },
            ],
            needsTrackedMatches: false,
          }),
        ),
        error: undefined,
      });

    try {
      const Stub = createRoutesStub([
        {
          path: '/profile/:id/c/:characterId',
          Component: Home,
          loader: pageLoader,
        },
        {
          path: '/resources/home/:userId/:characterId/:section',
          loader: () => ({ section: 'unavailable' }),
        },
      ]);
      render(<Stub initialEntries={['/profile/user-1/c/char-1']} />);

      expect(
        await screen.findByRole('button', {
          name: 'Start a session',
        }),
      ).toBeEnabled();
      expect(
        await screen.findByText(
          /Track Crucible matches to get starter targets/,
        ),
      ).toBeVisible();
      expect(pageLoader).toHaveBeenCalledTimes(1);

      await act(async () => {
        baseline.resolve({
          section: 'baseline',
          baseline: { matchesPlayed: 20, kd: 0.88, winRate: 0.5 },
        });
      });

      expect(
        await screen.findByRole('button', {
          name: 'Adopt 1.00 rolling K/D goal',
        }),
      ).toBeEnabled();
      expect(
        screen.queryByText(/Track Crucible matches to get starter targets/),
      ).not.toBeInTheDocument();
      expect(pageLoader).toHaveBeenCalledTimes(2);
    } finally {
      fetchContext.mockRestore();
    }
  });

  it('renders RecentFormPulse immediately with Top Loadouts skeleton while loadouts promise is pending, then streams cards on resolve', async () => {
    const loadoutsDeferred = createDeferred<TopLoadoutsResult>();
    const mockSession = makeSession({
      id: 'session-1',
      name: 'Trials Run 1',
      userId: 'user-1',
      characterId: 'char-1',
      startedAt: new Date(),
      completedAt: new Date(),
      aggregateIds: ['agg-1', 'agg-2'],
      status: 'complete',
      summary: {
        totalMatches: 2,
        wins: 2,
        losses: 0,
        kdRatio: 1.75,
      },
    });

    renderHomeRoute({
      sessions: [mockSession],
      loadouts: loadoutsDeferred.promise,
      error: undefined,
    });

    expect(screen.getByText(/welcome testguardian/i)).toBeInTheDocument();
    expect(screen.getByText(/recent form \(1 session\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /trials run 1/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Top Loadouts' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('top-loadouts-skeleton')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /view all loadouts/i }),
    ).not.toBeInTheDocument();

    await act(async () => {
      loadoutsDeferred.resolve({
        data: {
          items: [mockTopSnapshot],
          count: { 'snap-top-1': 15 },
          stats: {
            'snap-top-1': {
              kd: { value: 1.9 },
              kda: { value: 2.4 },
              standing: { value: 0.73 },
            },
          },
        },
        error: undefined,
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId('top-loadouts-skeleton'),
      ).not.toBeInTheDocument();
    });

    expect(screen.getByText('Void Rose Hunter')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view all loadouts/i }),
    ).toBeInTheDocument();
  });

  it('degrades only Top Loadouts section when loadouts stream fails while keeping OverviewHeader and RecentFormPulse rendered', async () => {
    const loadoutsDeferred = createDeferred<TopLoadoutsResult>();
    const mockSession = makeSession({
      id: 'session-1',
      name: 'Trials Run 1',
      userId: 'user-1',
      characterId: 'char-1',
      startedAt: new Date(),
      completedAt: new Date(),
      aggregateIds: ['agg-1', 'agg-2'],
      status: 'complete',
      summary: {
        totalMatches: 2,
        wins: 2,
        losses: 0,
        kdRatio: 1.75,
      },
    });

    renderHomeRoute({
      sessions: [mockSession],
      loadouts: loadoutsDeferred.promise,
      error: undefined,
    });

    await act(async () => {
      loadoutsDeferred.resolve({
        data: EMPTY_TOP_LOADOUTS,
        error: 'Failed to load top loadouts',
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText('Unable to Load Top Loadouts'),
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/welcome testguardian/i)).toBeInTheDocument();
    expect(screen.getByText(/recent form \(1 session\)/i)).toBeInTheDocument();
    expect(screen.queryByText('Unexpected Error')).not.toBeInTheDocument();
  });

  it('renders RecentFormPulse with session pill, Start a session CTA, and hides completed SessionCard when only completed sessions exist', () => {
    const mockSession = makeSession({
      id: 'session-1',
      name: 'Trials Run 1',
      userId: 'user-1',
      characterId: 'char-1',
      startedAt: new Date(),
      completedAt: new Date(),
      aggregateIds: ['agg-1', 'agg-2'],
      status: 'complete',
      summary: {
        totalMatches: 2,
        wins: 2,
        losses: 0,
        kdRatio: 1.75,
      },
    });

    renderHomeRoute({
      sessions: [mockSession],
      loadouts: emptyLoadoutsResult,
      error: undefined,
    });

    expect(screen.getByText(/welcome testguardian/i)).toBeInTheDocument();
    expect(screen.getByText(/recent form \(1 session\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/recent session/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /trials run 1/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/all modes · min\. 10 games/i)).toBeInTheDocument();
    expect(screen.getByText('Get in the Crucible!')).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: /start a session/i }),
    ).toBeInTheDocument();
  });

  it('renders RecentFormPulse with all recent sessions up to 5 when multiple sessions exist', () => {
    const mockSessions = [
      makeSession({
        id: 'session-1',
        name: 'Trials Run 1',
        userId: 'user-1',
        characterId: 'char-1',
        startedAt: new Date(),
        completedAt: new Date(),
        aggregateIds: ['agg-1', 'agg-2'],
        status: 'complete',
        summary: {
          totalMatches: 4,
          wins: 3,
          losses: 1,
          kdRatio: 1.5,
        },
      }),
      makeSession({
        id: 'session-2',
        name: 'Control Warmup',
        userId: 'user-1',
        characterId: 'char-1',
        startedAt: new Date(),
        completedAt: new Date(),
        aggregateIds: ['agg-3', 'agg-4'],
        status: 'complete',
        summary: {
          totalMatches: 4,
          wins: 2,
          losses: 2,
          kdRatio: 1.1,
        },
      }),
    ];

    renderHomeRoute({
      sessions: mockSessions,
      loadouts: emptyLoadoutsResult,
      error: undefined,
    });

    expect(screen.getByText(/recent form \(2 sessions\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /trials run 1/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /control warmup/i }),
    ).toBeInTheDocument();
  });

  it('gives an owner with no sessions a single Start a session action', async () => {
    renderHomeRoute({
      sessions: [],
      loadouts: emptyLoadoutsResult,
      error: undefined,
    });

    expect(
      screen.getByRole('heading', { name: 'Equipped Loadout' }),
    ).toBeInTheDocument();
    const track = screen.getByRole('button', { name: /start a session/i });
    expect(screen.queryByText('No Sessions Recorded')).not.toBeInTheDocument();

    await userEvent.click(track);
    const checkbox = screen.getByRole('checkbox', {
      name: /track competitive score/i,
    });
    expect(checkbox.closest('form')).toHaveAttribute(
      'action',
      '/action/start-session',
    );
  });

  it('renders Stop Session CTA when owner has an active pending session', () => {
    const activeSession = makeSession({
      id: 'session-live',
      name: 'Live Crucible',
      userId: 'user-1',
      characterId: 'char-1',
      startedAt: new Date(),
      status: 'pending',
    });

    const { container } = renderHomeRoute({
      sessions: [activeSession],
      loadouts: emptyLoadoutsResult,
      error: undefined,
    });

    expect(
      screen.getByRole('button', { name: /stop session/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /open live session/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /start a session/i }),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector('form[action="/action/end-session"]'),
    ).toBeInTheDocument();
  });

  it('does not render session start or stop forms when viewer inspects profile', () => {
    const hunter = makeCharacter({ id: 'char-1', class: 'Hunter' });
    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      profile: makeProfile({
        id: 'user-1',
        displayName: 'TestGuardian',
        characters: [hunter],
      }),
      character: hunter,
    });

    const { container } = renderHomeRoute({
      sessions: [],
      loadouts: emptyLoadoutsResult,
      error: undefined,
    });

    expect(
      screen.queryByRole('heading', { name: 'Equipped Loadout' }),
    ).not.toBeInTheDocument();

    expect(screen.getByText(/viewing testguardian/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /start.*session/i }),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector('form[action="/action/end-session"]'),
    ).not.toBeInTheDocument();
  });

  it('updates RecentFormPulse and resets Top Loadouts to skeleton immediately when switching characters inside startTransition', async () => {
    const char1Session = makeSession({
      id: 'session-char-1',
      name: 'Hunter Trials',
      userId: 'user-1',
      characterId: 'char-1',
      startedAt: new Date(),
      completedAt: new Date(),
      aggregateIds: ['agg-1'],
      status: 'complete',
      summary: { totalMatches: 2, wins: 2, losses: 0, kdRatio: 1.8 },
    });
    const char2Session = makeSession({
      id: 'session-char-2',
      name: 'Titan Control',
      userId: 'user-1',
      characterId: 'char-2',
      startedAt: new Date(),
      completedAt: new Date(),
      aggregateIds: ['agg-2'],
      status: 'complete',
      summary: { totalMatches: 3, wins: 2, losses: 1, kdRatio: 1.4 },
    });
    const char2Snapshot = makeSnapshot({
      ...mockTopSnapshot,
      id: 'snap-top-2',
      name: 'Arc Titan Build',
      characterId: 'char-2',
    });
    const char2LoadoutsDeferred = createDeferred<TopLoadoutsResult>();
    let switchToChar2!: () => void;

    const char1LoaderData: HomeLoaderData = {
      sessions: [char1Session],
      loadouts: {
        data: {
          items: [mockTopSnapshot],
          count: { 'snap-top-1': 15 },
          stats: {},
        },
        error: undefined,
      },
      goals: pendingGoals,
      error: undefined,
    };

    const char2LoaderData: HomeLoaderData = {
      sessions: [char2Session],
      loadouts: char2LoadoutsDeferred.promise,
      goals: pendingGoals,
      error: undefined,
    };

    function SwitchLayout() {
      const navigate = useNavigate();
      switchToChar2 = () => {
        const hunter = makeCharacter({ id: 'char-1', class: 'Hunter' });
        const titan = makeCharacter({ id: 'char-2', class: 'Titan' });
        mockUseProfileData.mockReturnValue({
          type: 'owner',
          profile: makeProfile({
            id: 'user-1',
            displayName: 'TestGuardian',
            characters: [hunter, titan],
          }),
          character: titan,
        });
        startTransition(() => {
          navigate('/profile/user-1/c/char-2');
        });
      };
      return <Outlet />;
    }

    const Stub = createRoutesStub([
      {
        Component: SwitchLayout,
        children: [
          {
            id: 'home',
            path: '/profile/:id/c/:characterId',
            loader: ({ params }) =>
              params.characterId === 'char-2'
                ? char2LoaderData
                : char1LoaderData,
            Component: Home,
          },
        ],
      },
      {
        path: '/resources/home/:userId/:characterId/:section',
        loader: () => ({ section: 'unavailable' }),
      },
    ]);

    render(
      <Stub
        initialEntries={['/profile/user-1/c/char-1']}
        hydrationData={{ loaderData: { home: char1LoaderData } }}
      />,
    );

    expect(
      screen.getByRole('button', { name: /hunter trials/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Void Rose Hunter')).toBeInTheDocument();

    await act(async () => {
      switchToChar2();
    });

    expect(
      screen.getByRole('button', { name: /titan control/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('top-loadouts-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('Void Rose Hunter')).not.toBeInTheDocument();

    await act(async () => {
      char2LoadoutsDeferred.resolve({
        data: {
          items: [char2Snapshot],
          count: { 'snap-top-2': 11 },
          stats: {},
        },
        error: undefined,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Arc Titan Build')).toBeInTheDocument();
    });
  });
});
