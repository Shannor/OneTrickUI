import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { cacheControlContext } from '~/.server/cache-control';
import {
  type CharacterSnapshot,
  getSnapshot,
  getSnapshotSessions,
} from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeCharacter,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import { makeLoadoutSessionStats, makeSession } from '~/test/session-fixtures';

import { loader as loadoutLoader } from './loadout';
import {
  LoadoutSessions,
  formatLoadoutSessionUsage,
  loader,
} from './loadout-sessions';

type LoadoutSessionsProps = ComponentProps<typeof LoadoutSessions>;

const DEFAULT_PARAMS = {
  id: 'user-1',
  characterId: 'char-1',
  snapshotId: 'snap-target',
};

function makeLoadoutSessionsProps(
  loaderData: LoadoutSessionsProps['loaderData'],
  params: LoadoutSessionsProps['params'] = DEFAULT_PARAMS,
): LoadoutSessionsProps {
  return { loaderData, params } as LoadoutSessionsProps;
}

const mockUseOptionalProfileData = vi.fn();
const mockUseLoadoutData = vi.fn();

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/hooks/use-route-loaders', () => ({
  useOptionalProfileData: () => mockUseOptionalProfileData(),
  useLoadoutData: () => mockUseLoadoutData(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getSnapshot: vi.fn(),
    getSnapshotSessions: vi.fn(),
  };
});

describe('loadout-sessions route loader and component', () => {
  const targetSnapshot: CharacterSnapshot = makeSnapshot({
    id: 'snap-target',
    name: 'Trials Prismatic Hunter',
  });

  const hunterCharacter = makeCharacter({ id: 'char-1', class: 'Hunter' });
  const ownerProfile = makeProfile({
    id: 'user-1',
    displayName: 'TestGuardian',
    characters: [hunterCharacter],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOptionalProfileData.mockReturnValue({
      type: 'public',
      profile: ownerProfile,
      character: hunterCharacter,
    });
    mockUseLoadoutData.mockReturnValue({
      snapshot: targetSnapshot,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-target',
    });
    vi.mocked(getSnapshot).mockResolvedValue(apiOk(targetSnapshot));
  });

  function makeCacheContext() {
    const state = { publicEligible: false, optOut: false };
    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, state);
    });
    return { state, context };
  }

  it('throws 404 without exposing sessions when the snapshot belongs to another profile or character', async () => {
    vi.mocked(getSnapshotSessions).mockResolvedValue(
      apiOk({
        items: [makeSession({ id: 'sess-other' })],
        loadoutStats: {},
      }),
    );

    for (const params of [
      { ...DEFAULT_PARAMS, id: 'someone-else' },
      { ...DEFAULT_PARAMS, characterId: 'char-other' },
    ]) {
      const { state, context } = makeCacheContext();
      const thrown = await loader(
        makeLoaderArgs({
          request: `http://localhost/profile/${params.id}/c/${params.characterId}/loadouts/snap-target/sessions`,
          params,
          context,
        }),
      ).catch((err: unknown) => err);

      expect(thrown).toBeInstanceOf(Response);
      expect((thrown as Response).status).toBe(404);
      expect(state.optOut).toBe(true);
    }
  });

  it('returns no sessions for a merged snapshot so the parent redirect wins', async () => {
    vi.mocked(getSnapshot).mockResolvedValue(
      apiOk(makeSnapshot({ ...targetSnapshot, mergedIntoId: 'snap-new' })),
    );
    vi.mocked(getSnapshotSessions).mockResolvedValue(
      apiOk({ items: [makeSession()], loadoutStats: {} }),
    );

    const result = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        params: DEFAULT_PARAMS,
      }),
    );

    expect(result).toEqual({ items: [], loadoutStats: {}, error: null });
  });

  it('opts out of the public cache while a session is active or competitive tracking is finalizing', async () => {
    const cases = [
      makeSession({ id: 'live', status: 'pending' }),
      makeSession({
        id: 'finalizing',
        status: 'complete',
        compTracking: { enabled: true, start: { points: 10 } },
      }),
    ];

    for (const session of cases) {
      vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
        apiOk({ items: [session], loadoutStats: {} }),
      );
      const { state, context } = makeCacheContext();
      await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
          params: DEFAULT_PARAMS,
          context,
        }),
      );
      expect(state.optOut).toBe(true);
    }
  });

  it('marks the response public-cacheable when every session is settled', async () => {
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiOk({
        items: [makeSession({ id: 'done', status: 'complete' })],
        loadoutStats: {},
      }),
    );
    const { state, context } = makeCacheContext();

    await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        params: DEFAULT_PARAMS,
        context,
      }),
    );

    expect(state.publicEligible).toBe(true);
    expect(state.optOut).toBe(false);
  });

  it('deduplicates getSnapshotSessions across parent loadout and child loadout-sessions loaders on the same request', async () => {
    vi.mocked(getAuth).mockResolvedValue(undefined);
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(targetSnapshot));
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiOk({
        items: [
          makeSession({ id: 'sess-active', name: 'Live Trials Card' }),
          makeSession({
            id: 'sess-done',
            name: 'Weekend Run',
            status: 'complete',
          }),
        ],
        loadoutStats: {
          'sess-active': makeLoadoutSessionStats({ matchesPlayed: 2 }),
          'sess-done': makeLoadoutSessionStats({ matchesPlayed: 5 }),
        },
      }),
    );

    const sharedRequest = new Request(
      'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
    );

    const [parentRes, childRes] = await Promise.all([
      loadoutLoader(
        makeLoaderArgs({ request: sharedRequest, params: DEFAULT_PARAMS }),
      ),
      loader(
        makeLoaderArgs({ request: sharedRequest, params: DEFAULT_PARAMS }),
      ),
    ]);

    expect(getSnapshotSessions).toHaveBeenCalledTimes(1);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(getSnapshotSessions).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-target' },
    });
    expect(parentRes).not.toBeInstanceOf(Response);
    if (parentRes instanceof Response) {
      throw new Error('Expected parent loader data');
    }
    expect(parentRes.sessionCount).toBe(2);
    expect(childRes.error).toBeNull();
    expect(childRes.items).toHaveLength(2);
  });

  it('deduplicates getSnapshotSessions on /sessions.data requests', async () => {
    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(targetSnapshot));
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiOk({
        items: [makeSession({ id: 'sess-1' })],
        loadoutStats: { 'sess-1': makeLoadoutSessionStats() },
      }),
    );

    const sharedDataRequest = new Request(
      'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions.data',
    );

    const [parentRes, childRes] = await Promise.all([
      loadoutLoader(
        makeLoaderArgs({ request: sharedDataRequest, params: DEFAULT_PARAMS }),
      ),
      loader(
        makeLoaderArgs({ request: sharedDataRequest, params: DEFAULT_PARAMS }),
      ),
    ]);

    expect(getSnapshotSessions).toHaveBeenCalledTimes(1);
    expect(parentRes).not.toBeInstanceOf(Response);
    if (parentRes instanceof Response) {
      throw new Error('Expected parent loader data');
    }
    expect(parentRes.sessionCount).toBe(1);
    expect(childRes.items).toHaveLength(1);
  });

  it('returns structured error state when API fails or rejects', async () => {
    vi.mocked(getSnapshotSessions).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'snapshot not found' }), 404),
    );

    const apiErrorResult = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        params: DEFAULT_PARAMS,
      }),
    );

    expect(apiErrorResult).toEqual({
      items: [],
      loadoutStats: {},
      error: 'snapshot not found',
    });

    vi.mocked(getSnapshotSessions).mockRejectedValueOnce(
      new Error('network reset'),
    );

    const rejectResult = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        params: DEFAULT_PARAMS,
      }),
    );

    expect(rejectResult).toEqual({
      items: [],
      loadoutStats: {},
      error: 'network reset',
    });
  });

  it('formats loadout session usage for single, partial, full, and unknown totals', () => {
    expect(formatLoadoutSessionUsage(4, 15)).toBe('Used in 4 of 15 matches');
    expect(formatLoadoutSessionUsage(1, 1)).toBe('Used in 1 of 1 match');
    expect(formatLoadoutSessionUsage(1)).toBe('Used in 1 match');
    expect(formatLoadoutSessionUsage(3, 0)).toBe('Used in 3 matches');
  });

  it('renders ordered SessionCards with per-session loadout usage stats and navigates on click', async () => {
    const activeSession = makeSession({
      id: 'sess-active',
      name: 'Active Trials Card',
      status: 'pending',
      summary: {
        totalMatches: 10,
        wins: 6,
        losses: 4,
        kdRatio: 1.2,
        winRate: 0.6,
        modesPlayed: ['Trials of Osiris'],
        companions: [],
      },
    });
    const completedSession = makeSession({
      id: 'sess-complete',
      name: 'Friday Comp Grind',
      status: 'complete',
      summary: {
        totalMatches: 15,
        wins: 8,
        losses: 7,
        kdRatio: 1.05,
        winRate: 0.53,
        modesPlayed: ['Competitive'],
        companions: [],
      },
    });

    const props = makeLoadoutSessionsProps({
      items: [activeSession, completedSession],
      loadoutStats: {
        'sess-active': makeLoadoutSessionStats({
          matchesPlayed: 2,
          wins: 0,
          losses: 0,
          kdRatio: 1.75,
        }),
        'sess-complete': makeLoadoutSessionStats({
          matchesPlayed: 4,
          wins: 3,
          losses: 1,
          kdRatio: 1.5,
        }),
      },
      error: null,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/sessions',
          element: <LoadoutSessions {...props} />,
        },
        {
          path: '/profile/:id/c/:characterId/sessions/:sessionId',
          element: <div>Target Session Page</div>,
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        ],
      },
    );

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'Active Trials Card',
      'Friday Comp Grind',
    ]);

    const activeStats = screen.getByTestId('loadout-session-stats-sess-active');
    expect(activeStats).toHaveTextContent('Used in 2 of 10 matches');
    expect(activeStats).toHaveTextContent('1.75 K/D');
    expect(activeStats).not.toHaveTextContent('0W–0L');

    const completedStats = screen.getByTestId(
      'loadout-session-stats-sess-complete',
    );
    expect(completedStats).toHaveTextContent('Used in 4 of 15 matches');
    expect(within(completedStats).getByText('3W–1L')).toBeInTheDocument();
    expect(completedStats).toHaveTextContent('1.50 K/D');

    await user.click(screen.getByText('Friday Comp Grind'));
    expect(await screen.findByText('Target Session Page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      '/profile/user-1/c/char-1/sessions/sess-complete',
    );
  });

  it('renders empty state with View Sessions link when no tracked sessions exist', () => {
    const props = makeLoadoutSessionsProps({
      items: [],
      loadoutStats: {},
      error: null,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/sessions',
          element: <LoadoutSessions {...props} />,
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText('No Tracked Sessions Yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Sessions' })).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/sessions',
    );
  });

  it('renders error empty state when loader returns an error', () => {
    const props = makeLoadoutSessionsProps({
      items: [],
      loadoutStats: {},
      error: 'Failed to load loadout sessions',
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/sessions',
          element: <LoadoutSessions {...props} />,
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts/snap-target/sessions',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Unable to Load Sessions')).toBeInTheDocument();
    expect(
      screen.getByText('Failed to load loadout sessions'),
    ).toBeInTheDocument();
  });
});
