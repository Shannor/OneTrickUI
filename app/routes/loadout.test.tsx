import '@testing-library/jest-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createLogger, withAuditMethods } from 'evlog';
import { type ComponentProps, startTransition, useState } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { cacheControlContext } from '~/.server/cache-control';
import { loggerContext } from '~/.server/logger';
import { action as deleteSnapshotAction } from '~/actions/delete-snapshot';
import {
  type CharacterSnapshot,
  deleteSnapshot,
  getSimilarSnapshots,
  getSnapshot,
  getSnapshotSessions,
} from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';
import { useSearchParamUpdater } from '~/hooks/use-search-param-updater';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeCharacter,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';
import {
  makeActionArgs,
  makeLoaderArgs,
  makeRouterContext,
} from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';

import { Loadout, loader } from './loadout';

type LoadoutProps = ComponentProps<typeof Loadout>;
type LoadoutLoaderData = Exclude<Awaited<ReturnType<typeof loader>>, Response>;

const DEFAULT_PARAMS = {
  id: 'user-1',
  characterId: 'char-1',
  snapshotId: 'snap-archived',
};

function makeLoadoutProps(
  loaderData: LoadoutProps['loaderData'],
  params: LoadoutProps['params'] = DEFAULT_PARAMS,
): LoadoutProps {
  return { loaderData, params } as LoadoutProps;
}

function expectLoaderData(
  result: Awaited<ReturnType<typeof loader>>,
): LoadoutLoaderData {
  expect(result).not.toBeInstanceOf(Response);
  if (result instanceof Response) {
    throw new Error('Expected loader data, received Response');
  }
  return result;
}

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
const mockUseNavigationState = vi.fn();

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/hooks/use-route-loaders', () => ({
  useProfileData: () => mockUseProfileData(),
  useNavigationState: () => mockUseNavigationState(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    deleteSnapshot: vi.fn(),
    getSnapshot: vi.fn(),
    getSimilarSnapshots: vi.fn(),
    getSnapshotSessions: vi.fn(),
  };
});

describe('loadout route loader and component', () => {
  const mockSnapshot: CharacterSnapshot = makeSnapshot({
    id: 'snap-archived',
    name: 'Archived Loadout',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
  });

  const hunterCharacter = makeCharacter({ id: 'char-1', class: 'Hunter' });
  const ownerProfile = makeProfile({
    id: 'user-1',
    displayName: 'TestGuardian',
    characters: [hunterCharacter],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      profile: ownerProfile,
      character: hunterCharacter,
    });
    mockUseNavigationState.mockReturnValue({
      scope: 'idle',
      isNavigating: false,
      isCrossRoute: false,
      isSameRoute: false,
      isSubTab: false,
      isScopedPending: false,
      nextLocation: undefined,
    });
    vi.mocked(getSnapshotSessions).mockResolvedValue(
      apiOk({ items: [], loadoutStats: {} }),
    );
  });

  it('returns 404 for a deleted snapshot without logging an error or fetching counts', async () => {
    vi.mocked(getSnapshot).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'Snapshot not found' }), 404),
    );
    const log = withAuditMethods(createLogger());
    const logError = vi.spyOn(log, 'error');
    const cacheState = { publicEligible: true, optOut: false };
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, log);
      ctx.set(cacheControlContext, cacheState);
    });

    await expect(
      loader(makeLoaderArgs({ params: DEFAULT_PARAMS, context })),
    ).rejects.toMatchObject({
      data: 'Loadout Not Found',
      init: { status: 404 },
    });

    expect(cacheState.optOut).toBe(true);
    expect(logError).not.toHaveBeenCalled();
    expect(getSimilarSnapshots).not.toHaveBeenCalled();
    expect(getSnapshotSessions).not.toHaveBeenCalled();
  });

  it('keeps an upstream server failure in the retryable loadout state', async () => {
    vi.mocked(getSnapshot).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'Service unavailable' }), 503),
    );

    await expect(
      loader(makeLoaderArgs({ params: DEFAULT_PARAMS })),
    ).resolves.toMatchObject({
      snapshot: undefined,
      error: 'Failed to load loadout',
    });
  });

  it('redirects synchronously to target loadout route when snapshot.mergedIntoId is present without calling getSimilarSnapshots even for owners', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(
      apiOk(
        makeSnapshot({
          ...mockSnapshot,
          mergedIntoId: 'snap-target-999',
        }),
      ),
    );

    const response = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
        params: DEFAULT_PARAMS,
      }),
    );

    expect(response).toBeInstanceOf(Response);
    if (!(response instanceof Response)) {
      throw new Error('Expected redirect Response');
    }
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/profile/user-1/c/char-1/loadouts/snap-target-999',
    );
    expect(getSimilarSnapshots).not.toHaveBeenCalled();
    expect(getSnapshotSessions).not.toHaveBeenCalled();
  });

  it('returns immediately on non-/similar routes while getSimilarSnapshots is pending with includeStats: false, and skips for non-owners', async () => {
    const similarDeferred =
      createDeferred<Awaited<ReturnType<typeof getSimilarSnapshots<false>>>>();
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSimilarSnapshots).mockReturnValueOnce(similarDeferred.promise);

    const result = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(result.snapshot).toEqual(mockSnapshot);
    expect(result.similarCount).toBeInstanceOf(Promise);
    expect(getSimilarSnapshots).toHaveBeenCalledTimes(1);
    expect(getSimilarSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-archived' },
      query: { includeStats: false },
    });

    similarDeferred.resolve(
      apiOk({
        target: mockSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({ ...mockSnapshot, id: 'sim-1' }),
            tier: 'high',
          }),
        ],
      }),
    );
    expect(await result.similarCount).toBe(1);

    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'other-viewer' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));

    const viewerResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(viewerResult.similarCount).toBe(0);
    expect(getSimilarSnapshots).toHaveBeenCalledTimes(1);
  });

  it('streams similarCount without blocking on /metrics route and resolves safely to 0 on API errors or rejections', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'timeout' })),
    );

    const errorResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/metrics',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(errorResult.snapshot).toEqual(mockSnapshot);
    expect(errorResult.similarCount).toBeInstanceOf(Promise);
    expect(await errorResult.similarCount).toBe(0);

    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSimilarSnapshots).mockRejectedValueOnce(
      new Error('backend down'),
    );

    const rejectResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(rejectResult.snapshot).toEqual(mockSnapshot);
    expect(await rejectResult.similarCount).toBe(0);
  });

  it('awaits resolved similarCount immediately when targeting /similar route', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
      apiOk({
        target: mockSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({ ...mockSnapshot, id: 'sim-1' }),
            tier: 'high',
          }),
          makeSimilarSnapshot({
            snapshot: makeSnapshot({ ...mockSnapshot, id: 'sim-2' }),
            tier: 'base',
          }),
        ],
      }),
    );

    const result = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/similar',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(result.similarCount).toBe(2);
    expect(getSimilarSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-archived' },
      query: { includeStats: true },
    });
  });

  it('renders "Similar" tab immediately while similarCount is pending and streams the count badge once resolved', async () => {
    const deferredCount = createDeferred<number>();
    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: deferredCount.promise,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByRole('tab', { name: /loadout/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /metrics/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
      /^Similar$/,
    );

    await act(async () => {
      deferredCount.resolve(3);
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
        'Similar3',
      );
    });
  });

  it('renders gracefully without crashing when similarCount promise rejects', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const deferredCount = createDeferred<number>();
    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: deferredCount.promise,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={router} />);

    await act(async () => {
      deferredCount.reject(new Error('stream aborted'));
    });

    expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
      /^Similar$/,
    );
    expect(screen.getByRole('tab', { name: /loadout/i })).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it('renders "Similar" tab with synchronous count for owner and hides for non-owner', () => {
    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: 4,
      sessionCount: 2,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    const { unmount } = render(<RouterProvider router={router} />);
    expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
      'Similar4',
    );
    unmount();

    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: ownerProfile,
      character: hunterCharacter,
    });

    const publicRouter = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={publicRouter} />);
    expect(
      screen.queryByRole('tab', { name: /similar/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /sessions/i })).toHaveTextContent(
      'Sessions2',
    );
  });

  it('forks evlog logger when streaming similarCount on non-/similar routes and uses direct logger on /similar', async () => {
    const forkSpy = vi.fn(
      async (_label: string, fn: () => void | Promise<void>) => {
        await fn();
      },
    );
    const mockLog = withAuditMethods(createLogger());
    mockLog.fork = forkSpy;
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(getSnapshot).mockResolvedValue(apiOk(mockSnapshot));
    vi.mocked(getSimilarSnapshots).mockResolvedValue(
      apiOk({
        target: mockSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({ ...mockSnapshot, id: 'sim-1' }),
            tier: 'high',
          }),
        ],
      }),
    );

    const detailsRes = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
          context,
        }),
      ),
    );

    expect(forkSpy).toHaveBeenCalledTimes(2);
    expect(forkSpy).toHaveBeenCalledWith(
      'loadout.similar_count',
      expect.any(Function),
    );
    expect(forkSpy).toHaveBeenCalledWith(
      'loadout.session_count',
      expect.any(Function),
    );
    expect(await detailsRes.similarCount).toBe(1);

    forkSpy.mockClear();

    const similarRes = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/similar',
          params: DEFAULT_PARAMS,
          context,
        }),
      ),
    );

    expect(forkSpy).not.toHaveBeenCalledWith(
      'loadout.similar_count',
      expect.any(Function),
    );
    expect(similarRes.similarCount).toBe(1);

    forkSpy.mockClear();
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiOk({ items: [makeSession({ id: 'sess-1' })], loadoutStats: {} }),
    );

    const sessionsRes = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/sessions',
          params: DEFAULT_PARAMS,
          context,
        }),
      ),
    );

    expect(forkSpy).not.toHaveBeenCalledWith(
      'loadout.session_count',
      expect.any(Function),
    );
    expect(sessionsRes.sessionCount).toBe(1);
  });

  it('streams sessionCount for guests without blocking and resolves to 0 on API errors or rejections', async () => {
    const sessionsDeferred =
      createDeferred<Awaited<ReturnType<typeof getSnapshotSessions<false>>>>();
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSnapshotSessions).mockReturnValueOnce(
      sessionsDeferred.promise,
    );

    const guestResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(guestResult.sessionCount).toBeInstanceOf(Promise);
    sessionsDeferred.resolve(
      apiOk({
        items: [makeSession({ id: 'sess-1' }), makeSession({ id: 'sess-2' })],
        loadoutStats: {},
      }),
    );
    expect(await guestResult.sessionCount).toBe(2);

    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'failed' })),
    );

    const errResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );
    expect(await errResult.sessionCount).toBe(0);

    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(mockSnapshot));
    vi.mocked(getSnapshotSessions).mockRejectedValueOnce(new Error('offline'));

    const rejectResult = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );
    expect(await rejectResult.sessionCount).toBe(0);
  });

  it('redirects merged snapshots to the replacement loadout and preserves the Sessions tab', async () => {
    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(getSnapshot).mockResolvedValue(
      apiOk(makeSnapshot({ ...mockSnapshot, mergedIntoId: 'snap-target-999' })),
    );

    const sessionsRedirect = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/sessions',
        params: DEFAULT_PARAMS,
      }),
    );
    expect(sessionsRedirect).toBeInstanceOf(Response);
    expect((sessionsRedirect as Response).headers.get('Location')).toBe(
      '/profile/user-1/c/char-1/loadouts/snap-target-999/sessions',
    );

    const sessionsDataRedirect = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived/sessions.data',
        params: DEFAULT_PARAMS,
      }),
    );
    expect((sessionsDataRedirect as Response).headers.get('Location')).toBe(
      '/profile/user-1/c/char-1/loadouts/snap-target-999/sessions',
    );
  });

  it('does not fetch or expose a session count when the snapshot belongs to a different profile', async () => {
    vi.mocked(getAuth).mockResolvedValue(undefined);
    vi.mocked(getSnapshot).mockResolvedValue(
      apiOk(makeSnapshot({ ...mockSnapshot, userId: 'someone-else' })),
    );

    const result = expectLoaderData(
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-archived',
          params: DEFAULT_PARAMS,
        }),
      ),
    );

    expect(result.sessionCount).toBe(0);
    expect(getSnapshotSessions).not.toHaveBeenCalled();
  });

  it('shows the Sessions child route item count in the tab badge when the initial parent count was stale', async () => {
    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: 0,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
          children: [
            {
              index: true,
              element: <div>Details</div>,
            },
            {
              path: 'sessions',
              id: 'loadout-sessions',
              loader: () => ({
                items: [
                  makeSession({ id: 'sess-1' }),
                  makeSession({ id: 'sess-2' }),
                  makeSession({ id: 'sess-3' }),
                ],
                loadoutStats: {},
                error: null,
              }),
              element: <div>Sessions list</div>,
            },
          ],
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={router} />);
    expect(screen.getByRole('tab', { name: /sessions/i })).toHaveTextContent(
      /^Sessions$/,
    );

    await act(async () => {
      await router.navigate(
        '/profile/user-1/c/char-1/loadouts/snap-archived/sessions',
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /sessions/i })).toHaveTextContent(
        'Sessions3',
      );
    });
  });

  it('renders "Sessions" tab immediately while sessionCount is pending and streams the badge for guests', async () => {
    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: ownerProfile,
      character: hunterCharacter,
    });
    const deferredCount = createDeferred<number>();
    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: 0,
      sessionCount: deferredCount.promise,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByRole('tab', { name: /sessions/i })).toHaveTextContent(
      /^Sessions$/,
    );

    await act(async () => {
      deferredCount.resolve(5);
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /sessions/i })).toHaveTextContent(
        'Sessions5',
      );
    });
  });

  it('resets SimilarCountBadge Suspense boundary when navigating between loadouts inside startTransition', async () => {
    const snap2: CharacterSnapshot = makeSnapshot({
      ...mockSnapshot,
      id: 'snap-second',
      name: 'Second Loadout',
    });
    const snap2CountDeferred = createDeferred<number>();
    let switchToSnap2!: () => void;

    function LoadoutSwitchHarness() {
      const [state, setState] = useState<{
        snapshot: CharacterSnapshot;
        similarCount: number | Promise<number>;
      }>({
        snapshot: mockSnapshot,
        similarCount: 4,
      });

      switchToSnap2 = () => {
        startTransition(() => {
          setState({
            snapshot: snap2,
            similarCount: snap2CountDeferred.promise,
          });
        });
      };

      const props = makeLoadoutProps({
        snapshot: state.snapshot,
        error: undefined,
        path: `https://d2onetrick.com/profile/user-1/c/char-1/loadouts/${state.snapshot.id}`,
        similarCount: state.similarCount,
        sessionCount: 0,
      });

      return (
        <TooltipProvider>
          <Loadout {...props} />
        </TooltipProvider>
      );
    }

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: <LoadoutSwitchHarness />,
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
      'Similar4',
    );

    await act(async () => {
      switchToSnap2();
    });

    expect(screen.getByDisplayValue('Second Loadout')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
      /^Similar$/,
    );

    await act(async () => {
      snap2CountDeferred.resolve(2);
    });

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /similar/i })).toHaveTextContent(
        'Similar2',
      );
    });
  });

  it('marks the tab outlet container aria-busy during sub-tab transitions without blocking controls', () => {
    mockUseNavigationState.mockReturnValue({
      scope: 'sub-tab',
      isNavigating: true,
      isCrossRoute: false,
      isSameRoute: false,
      isSubTab: true,
      isScopedPending: true,
      nextLocation: {
        pathname: '/profile/user-1/c/char-1/loadouts/snap-archived/metrics',
        search: '',
      },
    });

    const props = makeLoadoutProps({
      snapshot: mockSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: 3,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    const { container } = render(<RouterProvider router={router} />);

    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('exports exact gear for owners and a DIM template for public viewers', () => {
    const populatedSnapshot: CharacterSnapshot = makeSnapshot({
      ...mockSnapshot,
      name: 'Trials Solar Hunter',
      description: 'Precision build',
      armorSetBonuses: [
        {
          setHash: 742845781n,
          setName: 'Cruel Electrum',
          activeCount: 4,
          activePerks: [],
        },
      ],
      loadout: {
        1498876634: makeItemSnapshot({
          itemHash: 1432682459n,
          instanceId: '6917530208470402506',
          name: 'Fang of Ir Yut',
          bucketHash: 1498876634n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              bucketHash: 1498876634n,
              icon: '',
              instanceId: '6917530208470402506',
              itemHash: 1432682459n,
              itemTypeAndTierDisplayName: '',
              itemTypeDisplayName: 'Scout Rifle',
              name: 'Fang of Ir Yut',
              tierType: 5,
              tierTypeName: 'Legendary',
            }),
          }),
        }),
        3448274439: makeItemSnapshot({
          itemHash: 123n,
          instanceId: '6917530208470402507',
          name: 'Legendary Helmet',
          bucketHash: 3448274439n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              bucketHash: 3448274439n,
              icon: '',
              instanceId: '6917530208470402507',
              itemHash: 123n,
              itemTypeAndTierDisplayName: '',
              itemTypeDisplayName: 'Helmet',
              name: 'Legendary Helmet',
              tierType: 5,
              tierTypeName: 'Legendary',
            }),
          }),
        }),
        14239492: makeItemSnapshot({
          itemHash: 368733541n,
          instanceId: '6917530208470402508',
          name: "The Dragon's Shadow",
          bucketHash: 14239492n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              bucketHash: 14239492n,
              instanceId: '6917530208470402508',
              itemHash: 368733541n,
              itemTypeAndTierDisplayName: 'Exotic Chest Armor',
              itemTypeDisplayName: 'Chest Armor',
              name: "The Dragon's Shadow",
              tierType: 6,
              tierTypeName: 'Exotic',
            }),
            sockets: [
              makeSocket({
                plugHash: 1180408010,
                name: 'Health Mod',
                description: '',
                itemTypeDisplayName: 'General Armor Mod',
              }),
            ],
          }),
        }),
        3284755031: makeItemSnapshot({
          itemHash: 2240888816n,
          instanceId: '6917529759372517206',
          name: 'Gunslinger',
          bucketHash: 3284755031n,
          details: makeItemProperties({
            baseInfo: makeBaseItemInfo({
              bucketHash: 3284755031n,
              icon: '',
              instanceId: '6917529759372517206',
              itemHash: 2240888816n,
              itemTypeAndTierDisplayName: '',
              itemTypeDisplayName: 'Subclass',
              name: 'Gunslinger',
              tierType: 2,
              tierTypeName: 'Common',
            }),
            sockets: [
              makeSocket({
                plugHash: 2946990961,
                name: 'Tripmine Grenade',
                description: '',
                itemTypeDisplayName: 'Grenade Ability',
              }),
            ],
          }),
        }),
      },
    });

    const props = makeLoadoutProps({
      snapshot: populatedSnapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-archived',
      similarCount: 0,
      sessionCount: 0,
    });

    const ownerRouter = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    const { unmount } = render(<RouterProvider router={ownerRouter} />);
    const ownerLink = screen.getByRole('link', { name: /open in dim/i });
    const ownerHref = ownerLink.getAttribute('href')!;
    const ownerPayload = JSON.parse(
      new URL(ownerHref).searchParams.get('loadout')!,
    );
    expect(ownerPayload.classType).toBe(1);
    expect(ownerPayload.name).toBe('Trials Solar Hunter');
    expect(ownerPayload.notes).toBe('Precision build');
    expect(ownerPayload.equipped).toEqual([
      { id: '6917530208470402506', hash: 1432682459 },
      { id: '6917530208470402507', hash: 123 },
      { id: '6917530208470402508', hash: 368733541 },
      { id: '0', hash: 2240888816, socketOverrides: { 4: 2946990961 } },
    ]);
    expect(ownerPayload.parameters).toEqual({ mods: [1180408010] });
    unmount();

    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: ownerProfile,
      character: hunterCharacter,
    });

    const publicRouter = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-archived'],
      },
    );

    render(<RouterProvider router={publicRouter} />);
    const publicLink = screen.getByRole('link', {
      name: /open in dim as template/i,
    });
    const publicHref = publicLink.getAttribute('href')!;
    const publicPayload = JSON.parse(
      new URL(publicHref).searchParams.get('loadout')!,
    );
    expect(publicPayload.classType).toBe(1);
    expect(publicPayload.equipped).toEqual([
      { id: '0', hash: 1432682459 },
      { id: '0', hash: 2240888816, socketOverrides: { 4: 2946990961 } },
    ]);
    expect(publicPayload.parameters).toEqual({
      autoStatMods: false,
      exoticArmorHash: 368733541,
      setBonuses: { 742845781: 4 },
      mods: [1180408010],
    });
  });

  it('copies canonical Loadout Metrics share URL without unsupported gear params on the metrics tab', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const snapshot = makeSnapshot({ id: 'snap-1', name: 'Trials Build' });
    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: makeProfile({ id: 'user-1', displayName: 'Guardian' }),
      character: makeCharacter({ id: 'char-1', class: 'Hunter' }),
    });

    const props = makeLoadoutProps({
      snapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1',
      similarCount: 0,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/*',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts/snap-1/metrics?time=one-month&mode=trials&kinetic=1001&exotic=2001&mapSort=kd&mapDir=asc',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(writeText).toHaveBeenCalledWith(
      'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1/metrics?time=one-month&mode=trials&mapSort=kd&mapDir=asc',
    );
  });

  it('preserves active loadouts filters when deleting a loadout after switching tabs', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const user = userEvent.setup();
    const snapshot = makeSnapshot({ id: 'snap-1', name: 'Trials Build' });
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      profile: makeProfile({ id: 'user-1', displayName: 'Guardian' }),
      character: makeCharacter({ id: 'char-1', class: 'Hunter' }),
    });

    const props = makeLoadoutProps({
      snapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1',
      similarCount: 0,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts',
          element: <div>Loadouts List</div>,
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/*',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
          children: [
            {
              path: 'metrics',
              element: <MetricsFilterTrigger />,
            },
          ],
        },
        {
          path: '/action/delete-snapshot',
          action: ({ request }) =>
            deleteSnapshotAction(
              makeActionArgs({
                request,
                params: { id: 'user-1', characterId: 'char-1' },
                context: makeRouterContext(),
              }),
            ),
        },
      ],
      {
        initialEntries: [
          {
            pathname: '/profile/user-1/c/char-1/loadouts/snap-1',
            state: {
              loadoutsReturnTo:
                '/profile/user-1/c/char-1/loadouts?kinetic=1001&mode=trials',
            },
          },
        ],
      },
    );

    function MetricsFilterTrigger() {
      const { updateSearchParams } = useSearchParamUpdater();
      return (
        <button
          type="button"
          onClick={() =>
            updateSearchParams((params) => {
              params.set('time', 'one-month');
            })
          }
        >
          Change Metrics Filter
        </button>
      );
    }

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('tab', { name: 'Metrics' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts/snap-1/metrics',
      );
    });

    await user.click(
      screen.getByRole('button', { name: 'Change Metrics Filter' }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toBe('?time=one-month');
    });

    await user.click(screen.getByRole('button', { name: /delete loadout/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /delete loadout/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts',
      );
      expect(router.state.location.search).toBe(
        '?kinetic=1001&mode=trials&toast=snapshot_deleted&deletedSnapshot=snap-1',
      );
    });
  });

  it('redirects direct loadout visits to My Loadouts with deletion feedback', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-123',
        primaryMembershipId: 'mem-123',
      }),
    );
    vi.mocked(deleteSnapshot).mockResolvedValueOnce(apiOk(undefined, 204));

    const user = userEvent.setup();
    const snapshot = makeSnapshot({ id: 'snap-1', name: 'Trials Build' });
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      profile: makeProfile({ id: 'user-1', displayName: 'Guardian' }),
      character: makeCharacter({ id: 'char-1', class: 'Hunter' }),
    });

    const props = makeLoadoutProps({
      snapshot,
      error: undefined,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1',
      similarCount: 0,
      sessionCount: 0,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts',
          element: <div>Loadouts List</div>,
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/*',
          element: (
            <TooltipProvider>
              <Loadout {...props} />
            </TooltipProvider>
          ),
        },
        {
          path: '/action/delete-snapshot',
          action: ({ request }) =>
            deleteSnapshotAction(
              makeActionArgs({
                request,
                params: { id: 'user-1', characterId: 'char-1' },
                context: makeRouterContext(),
              }),
            ),
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/snap-1'],
      },
    );

    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /delete loadout/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /delete loadout/i }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts',
      );
      expect(router.state.location.search).toBe(
        '?toast=snapshot_deleted&deletedSnapshot=snap-1',
      );
    });
  });
});
