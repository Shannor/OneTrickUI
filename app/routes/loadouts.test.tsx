import '@testing-library/jest-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  Link,
  Outlet,
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
  useParams,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFixtureAuth, getAuth } from '~/.server/auth';
import {
  type CharacterSnapshot,
  type SnapshotLibraryFacets,
  getLoadoutComparison,
  getSnapshot,
  getSnapshots,
} from '~/api';
import { LoadoutCompareStore } from '~/components/loadout-compare-store';
import { CharacterLayout } from '~/layouts/character-layout';
import {
  apiError,
  apiOk,
  makeCharacter,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import {
  LoadoutComparison,
  loader as comparisonLoader,
  shouldRevalidate as shouldRevalidateComparison,
} from './loadout-comparison';
import { Loadouts, loader, shouldRevalidate } from './loadouts';

type LoadoutsProps = ComponentProps<typeof Loadouts>;

const DEFAULT_PARAMS = { id: 'user-1', characterId: 'char-1' };

function createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function makeLoadoutsProps(
  overrides: Partial<LoadoutsProps['loaderData']> = {},
  params: LoadoutsProps['params'] = DEFAULT_PARAMS,
): LoadoutsProps {
  return {
    params,
    loaderData: {
      loadouts: { items: [], count: {}, stats: {}, similarCounts: {} },
      selectedLoadouts: [],
      gameMode: 'allGameModes',
      minimumGames: 5,
      sortBy: 'created_at',
      page: 1,
      ...overrides,
    },
  } as LoadoutsProps;
}

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

const mockUseProfileData = vi.fn();
const mockLogError = vi.fn();

vi.mock('~/hooks/use-route-loaders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/hooks/use-route-loaders')>()),
  useProfileData: () => mockUseProfileData(),
}));

vi.mock('~/.server/logger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/logger')>()),
  getRequestLogger: () => ({ set: vi.fn(), error: mockLogError }),
}));

vi.mock('~/.server/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/auth')>()),
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getLoadoutComparison: vi.fn(),
    getSnapshot: vi.fn(),
    getSnapshots: vi.fn(),
    getSimilarSnapshots: vi.fn(),
  };
});

describe('Loadouts Route Component', () => {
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
  });

  const olderSnapshot: CharacterSnapshot = makeSnapshot({
    id: 'snap-1',
    name: 'Older Loadout',
    description: 'First loadout',
    hash: 'hash-1',
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  });

  const newerSnapshot: CharacterSnapshot = makeSnapshot({
    id: 'snap-2',
    name: 'Newer Loadout',
    description: 'Second loadout',
    hash: 'hash-2',
    createdAt: new Date('2024-06-01T00:00:00Z'),
    updatedAt: new Date('2024-06-01T00:00:00Z'),
  });

  describe('global comparison preview', () => {
    const library = '/profile/user-1/c/char-1/loadouts';
    const metrics = '/profile/user-1/c/char-1/metrics?mode=trials&map=Midtown';
    const builds = Array.from({ length: 11 }, (_, index) =>
      makeSnapshot({
        id: `build-${index + 1}`,
        name: `Build ${index + 1}`,
        userId: 'user-1',
        characterId: 'char-1',
        createdAt: new Date(Date.UTC(2026, 11, 31 - index)),
      }),
    );

    function renderGlobalCompare(
      initialEntry: string,
      enabled = true,
      isOwner = true,
    ) {
      mockUseProfileData.mockReturnValue({
        type: isOwner ? 'owner' : 'viewer',
        isOwner,
        isSignedIn: true,
        globalLoadoutCompare: enabled,
        profile: {
          ...ownerProfile,
          characters: [
            hunterCharacter,
            makeCharacter({ id: 'char-2', class: 'Warlock' }),
          ],
        },
        character: hunterCharacter,
      });
      vi.mocked(getAuth).mockResolvedValue(createFixtureAuth('user-1', 'mem'));
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => {
        const start = (query.page ?? 0) * 10;
        return apiOk({
          items:
            query.characterId === 'char-1'
              ? builds.slice(start, start + 10)
              : [],
          count: {},
          stats: {},
          similarCounts: {},
        });
      });
      vi.mocked(getLoadoutComparison).mockResolvedValue(
        apiOk({
          items: builds.slice(0, 2).map((snapshot) => ({
            snapshot,
            matchesPlayed: 8,
            kd: 1.5,
            winRate: 0.5,
          })),
          unavailableSnapshotIds: ['deleted'],
        }),
      );
      const router = createMemoryRouter(
        [
          {
            Component() {
              const { id, characterId } = useParams();
              return (
                <LoadoutCompareStore
                  characterPath={
                    enabled && isOwner && characterId
                      ? `/profile/${id}/c/${characterId}`
                      : undefined
                  }
                >
                  <Outlet />
                </LoadoutCompareStore>
              );
            },
            children: [
              { path: '/sessions', element: <h1>Community Sessions</h1> },
              {
                path: '/profile/:id/c/:characterId',
                Component: CharacterLayout,
                HydrateFallback: () => null,
                children: [
                  {
                    id: 'routes/loadouts',
                    path: 'loadouts',
                    loader: ({ request, params }) =>
                      loader(
                        makeLoaderArgs({
                          request,
                          params: {
                            id: params.id!,
                            characterId: params.characterId!,
                          },
                        }),
                      ),
                    shouldRevalidate,
                    Component() {
                      const loaderData = useLoaderData<typeof loader>();
                      const params = useParams<
                        typeof DEFAULT_PARAMS
                      >() as typeof DEFAULT_PARAMS;
                      return (
                        <Loadouts {...makeLoadoutsProps(loaderData, params)} />
                      );
                    },
                  },
                  {
                    path: 'metrics',
                    element: (
                      <>
                        <h1>Metrics</h1>
                        <Link to={library}>My Loadouts</Link>
                      </>
                    ),
                  },
                  {
                    id: 'routes/loadout-comparison',
                    path: 'loadouts/compare',
                    loader: ({ request, params }) =>
                      comparisonLoader(
                        makeLoaderArgs({
                          request,
                          params: {
                            id: params.id!,
                            characterId: params.characterId!,
                          },
                        }),
                      ),
                    shouldRevalidate: shouldRevalidateComparison,
                    Component() {
                      const loaderData =
                        useLoaderData<typeof comparisonLoader>();
                      return (
                        <LoadoutComparison
                          {...({ loaderData } as ComponentProps<
                            typeof LoadoutComparison
                          >)}
                        />
                      );
                    },
                  },
                ],
              },
            ],
          },
        ],
        { initialEntries: [initialEntry] },
      );
      render(<RouterProvider router={router} />);
      return router;
    }

    const dock = () => screen.getByRole('region', { name: 'Compare dock' });
    const card = (name: string) =>
      within(screen.getByRole('heading', { name }).closest('[tabindex="0"]')!);

    it('keeps full cards, caps selection across pages, and restores the tray after switching characters', async () => {
      const user = userEvent.setup();
      const router = renderGlobalCompare(library);
      await screen.findByRole('heading', { name: 'My Loadouts' });
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();

      await user.click(
        card('Build 1').getByRole('button', { name: '+ Compare' }),
      );
      expect(card('Build 1').getByText('Win Rate')).toBeVisible();
      expect(
        card('Build 1').getByRole('button', { name: 'In Compare (1/3)' }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        within(dock()).getByRole('button', { name: /^Compare$/ }),
      ).toBeDisabled();
      await user.click(
        card('Build 2').getByRole('button', { name: '+ Compare' }),
      );

      await act(async () => router.navigate(`${library}?page=2`));
      await user.click(
        card('Build 11').getByRole('button', { name: '+ Compare' }),
      );
      await act(async () => router.navigate(library));
      const fullButton = card('Build 3').getByRole('button', {
        name: 'Compare full',
      });
      expect(fullButton).toBeDisabled();
      await user.click(fullButton.parentElement!);
      expect(router.state.location.pathname).toBe(library);

      await act(async () => router.navigate(metrics));
      expect(
        within(dock()).getByRole('link', { name: 'Compare (3/3)' }),
      ).toBeVisible();
      await act(async () =>
        router.navigate('/profile/user-1/c/char-2/metrics'),
      );
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
      await act(async () => router.navigate(metrics));
      expect(within(dock()).getByText('Build 11')).toBeVisible();

      await act(async () => router.navigate('/sessions'));
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
      await act(async () => router.navigate(metrics));
      expect(within(dock()).getByText('Build 11')).toBeVisible();

      await user.click(
        within(dock()).getByRole('link', { name: 'Compare (3/3)' }),
      );
      expect(
        await screen.findByRole('heading', { name: 'Compare Loadouts' }),
      ).toBeVisible();
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
      const back = screen.getByRole('link', { name: 'Back to Metrics' });
      expect(back).toHaveAttribute('href', metrics);
      await user.click(back);
      await user.click(within(dock()).getByRole('button', { name: 'Clear' }));
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
    });

    it('restores a comparison deep link and prunes unavailable builds from the tray and return URL', async () => {
      const user = userEvent.setup();
      const origin = `${library}?minimum=0&compare=build-1,build-2,deleted#builds`;
      const query = new URLSearchParams({
        compare: 'build-1,build-2,deleted',
        compareFrom: origin,
      });
      const router = renderGlobalCompare(`${library}/compare?${query}`);
      expect(
        await screen.findByText('One selected loadout is no longer available.'),
      ).toBeVisible();
      const back = screen.getByRole('link', { name: 'Back to Loadouts' });
      expect(back).toHaveAttribute(
        'href',
        `${library}?minimum=0&compare=build-1%2Cbuild-2#builds`,
      );
      await user.click(back);
      expect(
        await screen.findByRole('link', { name: 'Compare (2/3)' }),
      ).toBeVisible();
      await user.click(
        within(dock()).getByRole('button', { name: 'Remove Build 2' }),
      );
      expect(
        new URLSearchParams(router.state.location.search).get('compare'),
      ).toBe('build-1');
      expect(
        card('Build 2').getByRole('button', { name: '+ Compare' }),
      ).toHaveAttribute('aria-pressed', 'false');
      await user.click(within(dock()).getByRole('button', { name: 'Clear' }));
      expect(router.state.location.search).toBe('?minimum=0');
      expect(router.state.location.hash).toBe('#builds');
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
    });

    it('keeps unavailable builds pruned after failed revalidation and browser Back', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshot).mockResolvedValue(
        apiError(makeOneTrickError({ message: 'Snapshot not found' }), 404),
      );
      const router = renderGlobalCompare(
        `${library}?compare=build-1,build-2,deleted`,
      );
      await user.click(
        await screen.findByRole('link', { name: 'Compare (3/3)' }),
      );
      expect(
        await screen.findByText('One selected loadout is no longer available.'),
      ).toBeVisible();

      vi.mocked(getLoadoutComparison).mockResolvedValueOnce(
        apiError(makeOneTrickError()),
      );
      await act(async () => router.revalidate());
      expect(
        await screen.findByText(
          'Unable to load this comparison. Try again in a moment.',
        ),
      ).toBeVisible();

      await act(async () => router.navigate(-1));
      expect(router.state.location.search).toBe(
        '?compare=build-1,build-2,deleted',
      );
      const compareLink = await screen.findByRole('link', {
        name: 'Compare (2/3)',
      });
      const url = new URL(
        compareLink.getAttribute('href')!,
        'http://localhost',
      );
      expect(url.searchParams.get('compare')).toBe('build-1,build-2');
    });

    it('recovers a restored loadout in the comparison deep link and lets the owner reselect it', async () => {
      const user = userEvent.setup();
      const restored = makeSnapshot({
        id: 'deleted',
        name: 'Restored Build',
        userId: 'user-1',
        characterId: 'char-1',
      });
      const selection = '?compare=build-1,build-2,deleted';
      const router = renderGlobalCompare(`${library}/compare${selection}`);
      expect(
        await screen.findByText('One selected loadout is no longer available.'),
      ).toBeVisible();

      vi.mocked(getSnapshot).mockResolvedValueOnce(
        apiOk({ ...restored, mergedIntoId: 'build-1' }),
      );
      await act(async () => router.navigate(`${library}${selection}`));
      expect(
        within(dock()).getByRole('link', { name: 'Compare (2/3)' }),
      ).toBeVisible();

      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [...builds.slice(0, 2), restored],
          count: {},
          stats: {},
          similarCounts: {},
        }),
      );
      await act(async () => router.revalidate());
      expect(
        within(dock()).getByRole('button', { name: 'Remove Restored Build' }),
      ).toBeVisible();

      await user.click(
        within(dock()).getByRole('button', { name: 'Remove Restored Build' }),
      );
      await user.click(
        card('Restored Build').getByRole('button', { name: '+ Compare' }),
      );
      expect(
        card('Restored Build').getByRole('button', {
          name: 'In Compare (3/3)',
        }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        new URLSearchParams(router.state.location.search).get('compare'),
      ).toBe('build-1,build-2,deleted');

      await act(async () =>
        router.navigate(`${metrics}&compare=build-1,build-2,deleted`),
      );
      expect(
        within(dock()).getByRole('button', { name: 'Remove Restored Build' }),
      ).toBeVisible();
    });

    it('clears cached unavailability when a restored build appears in My Loadouts without a comparison query', async () => {
      const user = userEvent.setup();
      const restored = makeSnapshot({
        id: 'deleted',
        name: 'Restored Build',
        userId: 'user-1',
        characterId: 'char-1',
      });
      const selection = 'build-1,build-2,deleted';
      const router = renderGlobalCompare(
        `${library}/compare?compare=${selection}`,
      );
      expect(
        await screen.findByText('One selected loadout is no longer available.'),
      ).toBeVisible();

      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [restored],
          count: {},
          stats: {},
          similarCounts: {},
        }),
      );
      await act(async () => router.navigate(library));
      await user.click(
        card('Restored Build').getByRole('button', { name: '+ Compare' }),
      );
      expect(
        card('Restored Build').getByRole('button', {
          name: 'In Compare (3/3)',
        }),
      ).toHaveAttribute('aria-pressed', 'true');

      await act(async () => router.navigate(`${metrics}&compare=${selection}`));
      expect(
        within(dock()).getByRole('button', { name: 'Remove Restored Build' }),
      ).toBeVisible();
    });

    it('keeps the legacy checkbox route when the preview is disabled', async () => {
      const user = userEvent.setup();
      renderGlobalCompare(library, false);
      await user.click(
        await screen.findByRole('button', { name: /^Compare$/ }),
      );
      expect(screen.getAllByRole('checkbox')).toHaveLength(10);
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
    });

    it('keeps inline controls and deep-linked selections private to the owner', async () => {
      renderGlobalCompare(`${library}?compare=build-1,build-2`, true, false);
      await screen.findByRole('heading', { name: 'Build 1' });
      expect(screen.queryByRole('button', { name: /compare/i })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Compare dock' })).toBeNull();
    });
  });

  it('renders loadouts in chronological order (newest first)', () => {
    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot, newerSnapshot],
        count: { 'snap-1': 5, 'snap-2': 10 },
        stats: {},
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'My Loadouts',
      }),
    ).toBeInTheDocument();

    const names = screen
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent);
    expect(names[0]).toBe('Newer Loadout');
    expect(names[1]).toBe('Older Loadout');
  });

  it('renders possessive heading for viewer profiles', () => {
    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: makeProfile({
        id: 'user-2',
        displayName: 'ViewedGuardian',
      }),
    });

    const props = makeLoadoutsProps();

    const router = createMemoryRouter([
      { path: '/', element: <Loadouts {...props} /> },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: "ViewedGuardian's Loadouts",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Compare' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      name: 'new selection',
      search: '?mode=trials',
      listMode: 'trials',
      selectFirstPair: true,
      map: null,
      fireteam: null,
    },
    {
      name: 'replacement',
      search:
        '?compare=snap-1,snap-2&compareMode=trials&minimum=0&map=Midtown&fireteam=solo',
      listMode: 'allGameModes',
      selectFirstPair: false,
      map: 'Midtown',
      fireteam: 'solo',
    },
  ] as const)(
    'preserves the $name across pages and compares in Trials',
    async ({ search, listMode, selectFirstPair, map, fireteam }) => {
      const user = userEvent.setup();
      const items = [
        olderSnapshot,
        newerSnapshot,
        ...Array.from({ length: 8 }, (_, i) =>
          makeSnapshot({
            ...olderSnapshot,
            id: `extra-${i}`,
            name: `Extra loadout ${i}`,
          }),
        ),
      ];
      const router = createMemoryRouter(
        [
          {
            path: '/loadouts',
            loader: ({ request }) => ({
              page: new URL(request.url).searchParams.has('page') ? 2 : 1,
            }),
            shouldRevalidate,
            Component: function List() {
              const { page } = useLoaderData<{ page: number }>();
              return (
                <Loadouts
                  {...makeLoadoutsProps({
                    loadouts: {
                      items:
                        page === 1
                          ? items
                          : [
                              makeSnapshot({
                                ...olderSnapshot,
                                id: 'third',
                                name: 'Third loadout',
                              }),
                            ],
                    },
                    page,
                    gameMode: listMode,
                    selectedLoadouts: page === 2 ? [olderSnapshot] : [],
                  })}
                />
              );
            },
          },
        ],
        { initialEntries: [`/loadouts${search}`] },
      );
      render(<RouterProvider router={router} />);
      if (selectFirstPair) {
        await user.click(
          await screen.findByRole('button', { name: /^Compare$/ }),
        );
        const pendingCompare = screen.getByRole('button', {
          name: 'Compare loadouts',
        });
        expect(pendingCompare).toBeDisabled();
        await user.click(
          await screen.findByRole('checkbox', { name: /older loadout/i }),
        );
        expect(pendingCompare).toBeDisabled();
        await user.click(
          await screen.findByRole('checkbox', { name: /newer loadout/i }),
        );
      }
      const pagination = await screen.findByRole('navigation', {
        name: 'Loadouts pagination',
      });
      await user.click(within(pagination).getByRole('link', { name: 'Next' }));
      const pinned = await screen.findByRole('region', {
        name: 'Selected loadouts',
      });
      expect(
        within(pinned).getByRole('checkbox', { name: /older loadout/i }),
      ).toBeChecked();
      await user.click(
        await screen.findByRole('checkbox', { name: /third loadout/i }),
      );
      expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
      const compare = screen.getByRole('link', { name: 'Compare loadouts' });
      const url = new URL(compare.getAttribute('href')!, 'http://localhost');
      expect(url.pathname).toBe('/loadouts/compare');
      expect(url.searchParams.get('compare')).toBe('snap-1,snap-2,third');
      expect(url.searchParams.get('mode')).toBe('trials');
      expect(url.searchParams.get('map')).toBe(map);
      expect(url.searchParams.get('fireteam')).toBe(fireteam);
      await user.click(
        within(pinned).getByRole('checkbox', { name: /older loadout/i }),
      );
      expect(screen.getByText('2 of 3 selected')).toBeVisible();
      expect(
        new URLSearchParams(router.state.location.search).get('compare'),
      ).toBe('snap-2,third');
    },
  );

  it('loads only off-page selections for the owner and keeps the current character’s snapshots', async () => {
    const args = makeLoaderArgs({
      params: DEFAULT_PARAMS,
      request:
        'http://localhost/profile/user-1/c/char-1/loadouts?compare=snap-1,snap-2,foreign',
      pattern: '/profile/:id/c/:characterId/loadouts',
    });
    vi.mocked(getSnapshots).mockResolvedValue(
      apiOk({ items: [olderSnapshot] }),
    );
    vi.mocked(getSnapshot)
      .mockResolvedValueOnce(apiOk(newerSnapshot))
      .mockResolvedValueOnce(
        apiOk(
          makeSnapshot({
            ...newerSnapshot,
            id: 'foreign',
            characterId: 'other-character',
          }),
        ),
      );

    vi.mocked(getAuth).mockResolvedValueOnce(
      createFixtureAuth('viewer', '123'),
    );
    expect(await loader(args)).toMatchObject({ selectedLoadouts: [] });
    expect(getSnapshot).not.toHaveBeenCalled();

    vi.mocked(getAuth).mockResolvedValueOnce(
      createFixtureAuth('user-1', '123'),
    );
    expect(await loader(args)).toMatchObject({
      selectedLoadouts: [{ id: 'snap-2' }],
    });
    expect(
      vi
        .mocked(getSnapshot)
        .mock.calls.map(([options]) => options.path.snapshotId),
    ).toEqual(['snap-2', 'foreign']);
  });

  it('renders minimum games note for viewing all loadouts', () => {
    const props = makeLoadoutsProps();

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByText('Set to 0 to view all loadouts.'),
    ).toBeInTheDocument();
  });

  it('renders pagination controls when there are full page items', () => {
    const tenSnapshots = Array.from({ length: 10 }, (_, i) =>
      makeSnapshot({
        ...olderSnapshot,
        id: `snap-${i}`,
        name: `Loadout ${i}`,
      }),
    );

    const props = makeLoadoutsProps({
      loadouts: {
        items: tenSnapshots,
        count: {},
        stats: {},
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
    expect(screen.getByRole('link', { name: /next/i })).toBeInTheDocument();
  });

  it('renders empty state when there are no loadouts', () => {
    const props = makeLoadoutsProps();

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Get in the Crucible!')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Play more games so your loadouts will start showing up!',
      ),
    ).toBeInTheDocument();
  });

  it('renders "X Similar" card badges when type === "owner"', () => {
    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot, newerSnapshot],
        count: { 'snap-1': 5, 'snap-2': 10 },
        stats: {},
        similarCounts: { 'snap-1': 3, 'snap-2': 0 },
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.queryByRole('switch', { name: /has similar loadouts/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /3 similar/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /0 similar/i }),
    ).not.toBeInTheDocument();
  });

  it('hides "X Similar" badges when type !== "owner"', () => {
    mockUseProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: ownerProfile,
      character: hunterCharacter,
    });

    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot, newerSnapshot],
        count: { 'snap-1': 5, 'snap-2': 10 },
        stats: {},
        similarCounts: { 'snap-1': 3, 'snap-2': 2 },
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <Loadouts {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.queryByRole('button', { name: /3 similar/i }),
    ).not.toBeInTheDocument();
  });

  it('carries active loadouts filters into loadout detail navigation state without stale toast params', async () => {
    const user = userEvent.setup();
    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot],
        count: { 'snap-1': 5 },
        stats: {},
        similarCounts: { 'snap-1': 3 },
      },
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts',
          element: <Loadouts {...props} />,
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: <div>Loadout Detail</div>,
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/similar',
          element: <div>Similar Loadouts</div>,
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts?kinetic=1001&mode=trials&toast=snapshot_deleted',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    await user.click(screen.getByText('Older Loadout'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts/snap-1',
      );
    });
    expect(router.state.location.state).toEqual({
      loadoutsReturnTo:
        '/profile/user-1/c/char-1/loadouts?kinetic=1001&mode=trials',
    });

    await act(async () => {
      await router.navigate(
        '/profile/user-1/c/char-1/loadouts?kinetic=1001&mode=trials',
      );
    });
    await user.click(screen.getByRole('button', { name: /3 similar/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts/snap-1/similar',
      );
    });
    expect(router.state.location.state).toEqual({
      loadoutsReturnTo:
        '/profile/user-1/c/char-1/loadouts?kinetic=1001&mode=trials',
    });
  });

  it('omits loadoutsReturnTo state when navigating from an unfiltered loadouts list', async () => {
    const user = userEvent.setup();
    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot],
        count: { 'snap-1': 5 },
        stats: {},
        similarCounts: {},
      },
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts',
          element: <Loadouts {...props} />,
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: <div>Loadout Detail</div>,
        },
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts'],
      },
    );

    render(<RouterProvider router={router} />);

    await user.click(screen.getByText('Older Loadout'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts/snap-1',
      );
    });
    expect(router.state.location.state).toBeNull();
  });

  it('omits hasSimilar from getSnapshots query even if present in URL search params', async () => {
    vi.mocked(getSnapshots).mockResolvedValueOnce(
      apiOk({
        items: [olderSnapshot],
        count: { 'snap-1': 5 },
        stats: {},
        similarCounts: { 'snap-1': 2 },
      }),
    );

    await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts?hasSimilar=true&page=1',
      }),
    );

    expect(getSnapshots).toHaveBeenCalledWith({
      query: {
        userId: 'user-1',
        characterId: 'char-1',
        count: 10,
        page: 0,
        minimumGames: 5,
        includeStats: true,
        sortBy: 'created_at',
      },
    });
  });

  it('updates URL mode query param and resets page when selecting a game mode pill', async () => {
    const props = makeLoadoutsProps({
      loadouts: {
        items: [olderSnapshot],
        count: { 'snap-1': 5 },
        stats: {},
        similarCounts: {},
      },
      page: 2,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/loadouts',
          element: <Loadouts {...props} />,
        },
      ],
      {
        initialEntries: ['/loadouts?page=2&minimum=0'],
      },
    );

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: 'Trials' }));
    expect(router.state.location.search).toBe('?minimum=0&mode=trials');

    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(router.state.location.search).toBe('?minimum=0');
  });

  it('renders clean pagination hrefs with zero recursive &amp; growth even when current search is corrupted', () => {
    const fullPage = Array.from({ length: 10 }, (_, idx) =>
      makeSnapshot({
        ...olderSnapshot,
        id: `snap-${idx + 1}`,
        name: `Loadout ${idx + 1}`,
      }),
    );

    const props = makeLoadoutsProps({
      loadouts: {
        items: fullPage,
        count: {},
        stats: {},
        similarCounts: {},
      },
      minimumGames: 0,
      sortBy: 'created_at',
      page: 2,
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/user-1/c/char-1/loadouts',
          element: <Loadouts {...props} />,
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/loadouts?minimum=0&amp;amp%3Bpage=2&amp;page=2',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    const prevLink = screen.getByRole('link', { name: /previous/i });
    const nextLink = screen.getByRole('link', { name: /next/i });

    expect(prevLink).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts?minimum=0',
    );
    expect(nextLink).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts?minimum=0&page=3',
    );
    expect(nextLink.getAttribute('href')).not.toContain('amp;');
  });

  it('sanitizes malformed amp;, unsupported minimum values, and invalid enum query params before calling getSnapshots', async () => {
    vi.mocked(getSnapshots).mockResolvedValueOnce(
      apiOk({
        items: [olderSnapshot],
        count: { 'snap-1': 5 },
        stats: {},
        similarCounts: {},
      }),
    );

    await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts?minimum=1&amp;page=2&mode=bogus&sortBy=invalid',
      }),
    );

    expect(getSnapshots).toHaveBeenCalledWith({
      query: {
        userId: 'user-1',
        characterId: 'char-1',
        count: 10,
        page: 1,
        minimumGames: 5,
        includeStats: true,
        sortBy: 'created_at',
      },
    });
  });
  describe('Loadouts library filters', () => {
    const path = '/profile/user-1/c/char-1/loadouts';
    const facets: SnapshotLibraryFacets = {
      kinetic: [],
      kineticType: [{ value: 'Hand Cannon', label: 'Hand Cannon', count: 12 }],
      energy: [],
      energyType: [{ value: 'Shotgun', label: 'Shotgun', count: 11 }],
      power: [],
      powerType: [],
      intrinsicFrame: [{ value: '401', label: 'Adaptive Frame', count: 12 }],
      kineticFrame: [{ value: '401', label: 'Adaptive Frame', count: 12 }],
      energyFrame: [{ value: '402', label: 'Aggressive Frame', count: 11 }],
      powerFrame: [],
      kineticTypeFrames: [
        {
          value: 'Hand Cannon',
          label: 'Hand Cannon',
          count: 12,
          frames: [{ value: '401', label: 'Adaptive Frame', count: 12 }],
        },
        {
          value: 'Scout Rifle',
          label: 'Scout Rifle',
          count: 5,
          frames: [{ value: '403', label: 'Precision Frame', count: 5 }],
        },
      ],
      energyTypeFrames: [
        {
          value: 'Shotgun',
          label: 'Shotgun',
          count: 11,
          frames: [{ value: '402', label: 'Aggressive Frame', count: 11 }],
        },
      ],
      powerTypeFrames: [],
      exotic: [],
      perk: [],
    };

    beforeEach(() => vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'true'));
    afterEach(() => vi.unstubAllEnvs());

    function renderLibraryRoute(search: string) {
      const router = createMemoryRouter(
        [
          {
            path,
            loader: ({ request }) =>
              loader(makeLoaderArgs({ request, params: DEFAULT_PARAMS })),
            shouldRevalidate,
            HydrateFallback: () => null,
            Component: () => (
              <Loadouts
                {...makeLoadoutsProps(
                  useLoaderData<LoadoutsProps['loaderData']>(),
                )}
              />
            ),
          },
        ],
        { initialEntries: [`${path}${search}`] },
      );
      const view = render(<RouterProvider router={router} />);
      return { router, container: view.container };
    }

    it('forwards normalized slot frames, gear, and library sorting with a zero-match minimum', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({ items: [], facets }),
      );
      await loader(
        makeLoaderArgs({
          params: DEFAULT_PARAMS,
          request: `http://localhost${path}?minimum=0&page=2&mode=trials&sortBy=kd_ratio&sortDir=asc&search=+Solar+&kinetic=1001&kineticType=Hand+Cannon&energyType=Shotgun&exotic=10000000000&perk=Slideshot&kineticFrame=401&energyFrame=402&powerFrame=403&intrinsicFrame=999&roll=irrelevant`,
        }),
      );

      expect(getSnapshots).toHaveBeenCalledWith({
        signal: expect.any(AbortSignal),
        query: {
          userId: DEFAULT_PARAMS.id,
          characterId: DEFAULT_PARAMS.characterId,
          page: 1,
          count: 10,
          minimumGames: 0,
          gameMode: 'trials',
          includeStats: true,
          sortBy: 'kd_ratio',
          sortDir: 'asc',
          search: 'Solar',
          kinetic: '1001',
          energyType: 'Shotgun',
          kineticFrame: '401',
          energyFrame: '402',
          powerFrame: '403',
          perk: 'Slideshot',
        },
      });
    });

    it('honors older any-slot links and withholds results when the server lacks explicit slot facets', async () => {
      const {
        kineticFrame: _kinetic,
        energyFrame: _energy,
        powerFrame: _power,
        ...legacyFacets
      } = facets;
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets: legacyFacets,
        }),
      );
      const result = await loader(
        makeLoaderArgs({
          params: DEFAULT_PARAMS,
          request: `http://localhost${path}?intrinsicFrame=401`,
        }),
      );
      expect(result.loadouts.items).toHaveLength(1);
      expect(
        vi.mocked(getSnapshots).mock.calls[0][0]?.query?.intrinsicFrame,
      ).toBe('401');
      expect(result.libraryError).toBeUndefined();

      const explicit = await loader(
        makeLoaderArgs({
          params: DEFAULT_PARAMS,
          request: `http://localhost${path}?kineticFrame=401&energyFrame=402`,
        }),
      );
      expect(explicit.loadouts.items).toEqual([]);
      expect(explicit.libraryError).toBe('slot-frames');
    });

    it('uses slot-specific results when an empty facet is omitted', async () => {
      const { powerFrame: _power, ...partialFacets } = facets;
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({ items: [olderSnapshot], facets: partialFacets }),
      );

      const result = await loader(
        makeLoaderArgs({
          params: DEFAULT_PARAMS,
          request: `http://localhost${path}?kineticFrame=401&energyFrame=402`,
        }),
      );
      expect(result.loadouts.items).toHaveLength(1);
      expect(result.libraryError).toBeUndefined();
    });

    it.each([true, false])(
      'logs request failures only when navigation was not canceled (aborted: %s)',
      async (aborted) => {
        const controller = new AbortController();
        const request = new Request(`http://localhost${path}?search=Solar`, {
          signal: controller.signal,
        });
        const error = new DOMException(
          aborted ? 'This request was canceled' : 'Snapshots unavailable',
          aborted ? 'AbortError' : 'NetworkError',
        );
        vi.mocked(getSnapshots).mockRejectedValueOnce(error);

        const result = loader(
          makeLoaderArgs({ params: DEFAULT_PARAMS, request }),
        );
        if (aborted) controller.abort();
        expect(await result).toMatchObject({ libraryError: 'request' });
        expect(mockLogError).toHaveBeenCalledTimes(aborted ? 0 : 1);
      },
    );

    it('ignores the library filters when their feature flag is disabled', async () => {
      vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'false');
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({ items: [olderSnapshot], facets }),
      );
      const result = await loader(
        makeLoaderArgs({
          params: DEFAULT_PARAMS,
          request: `http://localhost${path}?search=Solar&kineticFrame=401&sortDir=asc`,
        }),
      );
      expect(result.library).toBeUndefined();
      expect(result.loadouts.items).toHaveLength(1);
      expect(getSnapshots).toHaveBeenCalledWith({
        query: {
          userId: 'user-1',
          characterId: 'char-1',
          includeStats: true,
          page: 0,
          count: 10,
          minimumGames: 5,
          sortBy: 'created_at',
        },
      });
    });

    it('applies gear and search, resets page, and keeps selection and shareable filters', async () => {
      const user = userEvent.setup();
      const copy = vi.spyOn(navigator.clipboard, 'writeText');
      vi.mocked(getAuth).mockResolvedValue(createFixtureAuth('user-1', '123'));
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 21,
        }),
      );
      vi.mocked(getSnapshot).mockResolvedValue(apiOk(olderSnapshot));
      const { router } = renderLibraryRoute(
        '?page=2&minimum=0&compare=snap-1&sortDir=asc&utm_source=ignored',
      );
      await user.click(
        await screen.findByRole('button', { name: 'Gear filters' }),
      );
      const drawer = screen.getByRole('dialog', { name: 'Gear filters' });
      expect(
        within(drawer).queryByRole('button', {
          name: 'Filter by Kinetic frame',
        }),
      ).not.toBeInTheDocument();
      expect(
        within(drawer).getByRole('tab', { name: 'Weapon breakdown' }),
      ).toBeEnabled();
      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Kinetic',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Hand Cannon\s*12 loadouts/ }),
      );
      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Energy',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Shotgun\s*11 loadouts/ }),
      );
      expect(vi.mocked(getSnapshots)).toHaveBeenCalledTimes(1);
      await user.click(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      );
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.get('kineticType')).toBe('Hand Cannon');
        expect(params.get('energyType')).toBe('Shotgun');
        expect(params.get('compare')).toBe('snap-1');
        expect(params.has('page')).toBe(false);
      });

      await user.type(
        screen.getByRole('searchbox', { name: 'Search loadouts' }),
        'Solar',
      );
      await user.click(screen.getByRole('button', { name: 'Search' }));
      await waitFor(() => {
        expect(router.state.location.search).toContain('search=Solar');
        const next = screen.getByRole('link', { name: 'Next' });
        const nextParams = new URL(
          next.getAttribute('href')!,
          'http://localhost',
        ).searchParams;
        expect(Object.fromEntries(nextParams)).toEqual({
          page: '2',
          minimum: '0',
          compare: 'snap-1',
          sortDir: 'asc',
          search: 'Solar',
          kineticType: 'Hand Cannon',
          energyType: 'Shotgun',
        });
      });
      await user.click(screen.getByRole('button', { name: 'Share' }));
      const copied = new URL(copy.mock.calls.at(-1)![0]);
      expect(Object.fromEntries(copied.searchParams)).toEqual({
        minimum: '0',
        sortDir: 'asc',
        search: 'Solar',
        kineticType: 'Hand Cannon',
        energyType: 'Shotgun',
      });

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.has('compare')).toBe(false);
        expect(params.get('search')).toBe('Solar');
        expect(params.get('kineticType')).toBe('Hand Cannon');
      });
    });

    it('filters by Weapon type then Frame in the Weapon breakdown tab and resets frame when type changes', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 12,
        }),
      );
      const { router } = renderLibraryRoute('?minimum=0');

      await user.click(
        await screen.findByRole('button', { name: 'Gear filters' }),
      );
      const drawer = screen.getByRole('dialog', { name: 'Gear filters' });
      await user.click(
        within(drawer).getByRole('tab', { name: 'Weapon breakdown' }),
      );
      expect(
        within(drawer).queryByRole('button', {
          name: 'Filter by Kinetic frame',
        }),
      ).not.toBeInTheDocument();

      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Kinetic weapon type',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Hand Cannon\s*12 loadouts/ }),
      );
      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Kinetic frame',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Adaptive Frame\s*12 loadouts/ }),
      );

      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Kinetic weapon type',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Scout Rifle\s*5 loadouts/ }),
      );
      await user.click(
        within(drawer).getByRole('button', {
          name: 'Filter by Kinetic frame',
        }),
      );
      await user.click(
        screen.getByRole('option', { name: /Precision Frame\s*5 loadouts/ }),
      );
      await user.click(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      );

      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.get('kineticType')).toBe('Scout Rifle');
        expect(params.get('kineticFrame')).toBe('403');
      });

      const combinedChip = await screen.findByRole('button', {
        name: 'Remove Kinetic Scout Rifle · Precision Frame',
      });
      expect(
        screen.queryByRole('button', { name: 'Remove Kinetic Scout Rifle' }),
      ).not.toBeInTheDocument();
      await user.click(combinedChip);
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.has('kineticType')).toBe(false);
        expect(params.has('kineticFrame')).toBe(false);
      });
    });

    it('renders removable chips for bookmarked slot frame URL params', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
        }),
      );
      const { router } = renderLibraryRoute(
        '?minimum=0&kineticFrame=401&energyFrame=402',
      );
      const kineticChip = await screen.findByRole('button', {
        name: 'Remove Kinetic Adaptive Frame',
      });
      expect(
        screen.getByRole('button', { name: 'Remove Energy Aggressive Frame' }),
      ).toBeVisible();
      await user.click(kineticChip);
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.has('kineticFrame')).toBe(false);
        expect(params.get('energyFrame')).toBe('402');
      });
    });
    it('disables paging until a pending search and its page reset commit', async () => {
      const user = userEvent.setup();
      const pending = createDeferred();
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => {
        if (query.search) await pending.promise;
        return apiOk({ items: [olderSnapshot], facets, totalCount: 30 });
      });
      const { router, container } = renderLibraryRoute('?page=2');

      const pager = await screen.findByRole('navigation', {
        name: 'Loadouts pagination',
      });
      expect(
        within(pager).getByRole('link', { name: 'Previous' }),
      ).toBeVisible();
      expect(within(pager).getByRole('link', { name: 'Next' })).toBeVisible();

      await user.type(
        screen.getByRole('searchbox', { name: 'Search loadouts' }),
        'Solar',
      );
      await user.click(screen.getByRole('button', { name: 'Search' }));
      expect(screen.getByRole('status')).toHaveTextContent('Updating…');
      expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
      expect(
        within(pager).getByRole('button', { name: 'Previous' }),
      ).toBeDisabled();
      const next = within(pager).getByRole('button', { name: 'Next' });
      expect(next).toBeDisabled();
      await user.click(next);
      expect(router.state.navigation.location?.search).toBe('?search=Solar');

      await act(async () => pending.resolve());
      expect(router.state.location.search).toBe('?search=Solar');
      expect(within(pager).getByRole('link', { name: 'Next' })).toHaveAttribute(
        'href',
        `${path}?search=Solar&page=2`,
      );
    });

    it('keeps rapid Compare selections and enforces the limit against the pending list', async () => {
      const user = userEvent.setup();
      const pending = createDeferred();
      const items = [
        olderSnapshot,
        newerSnapshot,
        makeSnapshot({ id: 'snap-3', name: 'Third Loadout' }),
        makeSnapshot({ id: 'snap-4', name: 'Fourth Loadout' }),
      ];
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => {
        if (query.search) await pending.promise;
        return apiOk({ items, facets, totalCount: items.length });
      });
      const { router } = renderLibraryRoute('?compare=snap-1');

      const box = await screen.findByRole('searchbox', {
        name: 'Search loadouts',
      });
      await user.type(box, 'Solar');
      await user.click(screen.getByRole('button', { name: 'Search' }));
      expect(screen.getByRole('status')).toHaveTextContent('Updating…');
      await user.click(
        screen.getByRole('checkbox', { name: 'Include Newer Loadout' }),
      );
      await user.click(
        screen.getByRole('checkbox', { name: 'Include Third Loadout' }),
      );
      await user.click(
        screen.getByRole('checkbox', { name: 'Include Fourth Loadout' }),
      );

      await act(async () => pending.resolve());
      const params = new URLSearchParams(router.state.location.search);
      expect(params.get('search')).toBe('Solar');
      expect(params.get('compare')).toBe('snap-1,snap-2,snap-3');
      expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: 'Include Fourth Loadout' }),
      ).toBeDisabled();
      expect(
        screen.getByRole('link', { name: 'Compare loadouts' }),
      ).toBeVisible();
    });

    it('clears an in-flight search before the first query has committed', async () => {
      const user = userEvent.setup();
      const pending = createDeferred();
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => {
        if (query.search) await pending.promise;
        return apiOk({ items: [olderSnapshot], facets, totalCount: 1 });
      });
      const { router } = renderLibraryRoute('?sortDir=asc');

      await user.type(
        await screen.findByRole('searchbox', { name: 'Search loadouts' }),
        'Solar',
      );
      await user.click(screen.getByRole('button', { name: 'Search' }));
      expect(router.state.navigation.location?.search).toContain(
        'search=Solar',
      );
      await user.click(screen.getByRole('button', { name: 'Clear search' }));

      await act(async () => pending.resolve());
      expect(router.state.location.search).toBe('?sortDir=asc');
      expect(
        screen.getByRole('searchbox', { name: 'Search loadouts' }),
      ).toHaveValue('');
    });

    it('shows a filtered result strip and clears filters while keeping sort and comparison params', async () => {
      const user = userEvent.setup();
      vi.mocked(getAuth).mockResolvedValue(createFixtureAuth('user-1', '123'));
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => {
        const filtered = Boolean(query.search || query.kineticFrame);
        return apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: filtered ? 3 : 42,
          unfilteredTotalCount: 42,
        });
      });
      const { router } = renderLibraryRoute(
        '?search=Solar&kineticFrame=401&mode=trials&minimum=10&page=2&sortBy=kd_ratio&sortDir=asc&compare=snap-1',
      );

      expect(await screen.findByText('3 of 42 loadouts')).toBeVisible();
      const clearButton = screen.getByRole('button', {
        name: 'Clear filters',
      });
      await user.click(clearButton);

      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(Object.fromEntries(params)).toEqual({
          sortBy: 'kd_ratio',
          sortDir: 'asc',
          compare: 'snap-1',
        });
        expect(screen.getByText('42 of 42 loadouts')).toBeVisible();
      });
    });

    it('shows the result count and offers to disable the minimum when it hides loadouts', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) => ({
        ...apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: query.minimumGames === 0 ? 42 : 12,
          unfilteredTotalCount: 42,
        }),
      }));
      const { router } = renderLibraryRoute('');

      expect(await screen.findByText('12 of 42 loadouts')).toBeVisible();
      expect(
        screen.queryByRole('button', { name: 'Clear filters' }),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole('button', {
          name: 'Show all (min 0)',
        }),
      );
      await waitFor(() => {
        expect(
          new URLSearchParams(router.state.location.search).get('minimum'),
        ).toBe('0');
        expect(screen.getByText('42 of 42 loadouts')).toBeVisible();
        expect(
          screen.queryByRole('button', { name: 'Show all (min 0)' }),
        ).not.toBeInTheDocument();
      });
    });

    it('renders a contextual zero-match empty state with Clear filters and Minimum Matches Off actions', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockImplementation(async ({ query }) =>
        apiOk({
          items: query.minimumGames === 0 ? [olderSnapshot] : [],
          facets,
          totalCount: query.minimumGames === 0 ? 1 : 0,
          unfilteredTotalCount: 42,
        }),
      );
      const { router } = renderLibraryRoute('?search=Solar&kineticFrame=401');

      expect(
        await screen.findByRole('heading', {
          name: 'No Loadouts Match Your Filters',
        }),
      ).toBeVisible();
      expect(screen.getByText('0 of 42 loadouts')).toBeVisible();
      expect(
        screen.getAllByRole('button', { name: 'Clear filters' }),
      ).toHaveLength(1);

      await user.click(
        screen.getByRole('button', {
          name: 'Show all loadouts (Minimum Matches: Off)',
        }),
      );
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.get('minimum')).toBe('0');
        expect(params.get('search')).toBe('Solar');
        expect(params.get('kineticFrame')).toBe('401');
      });
      expect(await screen.findByText('1 of 42 loadouts')).toBeVisible();
    });

    it('hides the Minimum Matches Off action when minimum is already off', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [],
          facets,
          totalCount: 0,
          unfilteredTotalCount: 42,
        }),
      );
      renderLibraryRoute('?search=NoMatch&minimum=0');

      expect(
        await screen.findByRole('heading', {
          name: 'No Loadouts Match Your Filters',
        }),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'Clear filters' }),
      ).toBeVisible();
      expect(
        screen.queryByRole('button', {
          name: 'Show all loadouts (Minimum Matches: Off)',
        }),
      ).not.toBeInTheDocument();
    });

    it.each([
      [42, 'None of your 42 loadouts meet the 5-match minimum.'],
      [1, 'Your 1 loadout does not meet the 5-match minimum.'],
      [undefined, 'No loadouts meet the 5-match minimum.'],
    ])(
      'distinguishes loadouts hidden only by Minimum Matches from an empty library (%s total)',
      async (unfilteredTotalCount, expectedDescription) => {
        vi.mocked(getSnapshots).mockResolvedValueOnce(
          apiOk({
            items: [],
            facets,
            totalCount: 0,
            ...(unfilteredTotalCount !== undefined
              ? { unfilteredTotalCount }
              : {}),
          }),
        );
        renderLibraryRoute('');

        expect(
          await screen.findByRole('heading', {
            name: 'No Loadouts Match Your Filters',
          }),
        ).toBeVisible();
        expect(screen.getByText(expectedDescription)).toBeVisible();
        expect(
          screen.queryByRole('button', { name: 'Clear filters' }),
        ).not.toBeInTheDocument();
        expect(
          screen.getByRole('button', {
            name: 'Show all loadouts (Minimum Matches: Off)',
          }),
        ).toBeVisible();
      },
    );

    it('falls back to the generic empty state when the character has no loadouts recorded yet', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [],
          facets,
          totalCount: 0,
          unfilteredTotalCount: 0,
        }),
      );
      renderLibraryRoute('');

      expect(
        await screen.findByRole('heading', { name: 'Get in the Crucible!' }),
      ).toBeVisible();
      expect(screen.getByText('0 of 0 loadouts')).toBeVisible();
    });

    it('keeps Clear filters accessible in the strip when active filters are applied to an empty library', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [],
          facets,
          totalCount: 0,
          unfilteredTotalCount: 0,
        }),
      );
      renderLibraryRoute('?search=Solar');

      expect(
        await screen.findByRole('heading', { name: 'Get in the Crucible!' }),
      ).toBeVisible();
      expect(screen.getByText('0 of 0 loadouts')).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'Clear filters' }),
      ).toBeVisible();
    });

    it('offers a link back to page 1 instead of a filter empty state when past the last page', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [],
          facets,
          totalCount: 12,
          unfilteredTotalCount: 42,
        }),
      );
      renderLibraryRoute('?search=Solar&page=3');

      expect(
        await screen.findByRole('heading', {
          name: 'No Loadouts on This Page',
        }),
      ).toBeVisible();
      expect(screen.getByRole('link', { name: 'First page' })).toHaveAttribute(
        'href',
        `${path}?search=Solar`,
      );
    });

    it('keeps the original empty state and hides the result strip when the feature flag is off', async () => {
      vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'false');
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [],
          facets,
          totalCount: 0,
          unfilteredTotalCount: 42,
        }),
      );
      renderLibraryRoute('?search=Solar');

      expect(
        await screen.findByRole('heading', { name: 'Get in the Crucible!' }),
      ).toBeVisible();
      expect(
        screen.queryByText(/^\d+ of \d+ loadouts$/),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Clear filters' }),
      ).not.toBeInTheDocument();
    });

    it('falls back to matching count when unfilteredTotalCount is absent', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
        }),
      );
      renderLibraryRoute('?search=Solar');

      expect(await screen.findByText('1 matching loadout')).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'Clear filters' }),
      ).toBeVisible();
    });

    it('links to Metrics preserving mode and gear filters while dropping Loadouts-only params', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
          unfilteredTotalCount: 42,
        }),
      );
      renderLibraryRoute(
        '?mode=trials&kinetic=1001&exotic=4001&intrinsicFrame=303032099&search=Solar&minimum=10&sortBy=kd_ratio&sortDir=asc&page=2',
      );

      const link = await screen.findByRole('link', {
        name: 'Analyze in Metrics',
      });
      expect(link).toHaveAttribute(
        'href',
        '/profile/user-1/c/char-1/metrics?mode=trials&kinetic=1001&exotic=4001',
      );
    });

    it('forwards cross-slot weaponType and weaponFrame to getSnapshots, shows the Breakdown chip, and hands back to Metrics', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 33,
          unfilteredTotalCount: 236,
        }),
      );
      const { router } = renderLibraryRoute(
        '?minimum=0&weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
      );

      const chip = await screen.findByRole('button', {
        name: 'Remove weapon breakdown',
      });
      expect(chip).toHaveTextContent('Breakdown');
      expect(chip).toHaveTextContent('Hand Cannon · Aggressive Frame');
      expect(vi.mocked(getSnapshots)).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            weaponType: 'Hand Cannon',
            weaponFrame: 'Aggressive Frame',
          }),
        }),
      );
      expect(
        screen.getByRole('link', { name: 'Analyze in Metrics' }),
      ).toHaveAttribute(
        'href',
        '/profile/user-1/c/char-1/metrics?weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
      );

      await user.click(chip);
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.has('weaponType')).toBe(false);
        expect(params.has('weaponFrame')).toBe(false);
      });
    });

    it('keeps Apply filters disabled when reopening the Loadouts drawer with a Metrics breakdown handoff', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 33,
          unfilteredTotalCount: 236,
        }),
      );
      renderLibraryRoute(
        '?minimum=0&weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
      );

      await user.click(
        await screen.findByRole('button', { name: 'Gear filters, 1 active' }),
      );
      const drawer = screen.getByRole('dialog', { name: 'Gear filters' });
      expect(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      ).toBeDisabled();
      expect(
        within(drawer).getByRole('button', { name: 'Reset breakdown' }),
      ).toBeEnabled();
    });

    it('preserves specific Gear weapon filters when resetting breakdown', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets: {
            ...facets,
            kinetic: [{ value: '1001', label: 'Rose', count: 5 }],
          },
          totalCount: 5,
          unfilteredTotalCount: 20,
        }),
      );
      const { router } = renderLibraryRoute(
        '?minimum=0&kinetic=1001&energyType=Shotgun&energyFrame=402',
      );

      await user.click(
        await screen.findByRole('button', { name: 'Gear filters, 2 active' }),
      );
      const drawer = screen.getByRole('dialog', { name: 'Gear filters' });
      await user.click(
        within(drawer).getByRole('button', { name: 'Reset breakdown' }),
      );
      await user.click(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      );
      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.get('kinetic')).toBe('1001');
        expect(params.has('energyType')).toBe(false);
        expect(params.has('energyFrame')).toBe(false);
      });
    });

    it('disables Reset breakdown on Loadouts when only non-slot filters are active', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [olderSnapshot],
          facets: {
            ...facets,
            exotic: [{ value: '4001', label: 'St0mp-EE5', count: 5 }],
          },
          totalCount: 5,
          unfilteredTotalCount: 20,
        }),
      );
      renderLibraryRoute('?minimum=0&exotic=4001');
      await user.click(
        await screen.findByRole('button', { name: 'Gear filters, 1 active' }),
      );
      const exoticDrawer = screen.getByRole('dialog', { name: 'Gear filters' });
      await user.click(
        within(exoticDrawer).getByRole('tab', { name: 'Weapon breakdown' }),
      );
      expect(
        within(exoticDrawer).getByRole('button', { name: 'Reset breakdown' }),
      ).toBeDisabled();
    });

    it('disables Analyze in Metrics when no transferable mode or gear filter is active', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
          unfilteredTotalCount: 1,
        }),
      );
      renderLibraryRoute('?search=Solar&minimum=0');

      const button = await screen.findByRole('button', {
        name: 'Analyze in Metrics',
      });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await userEvent.hover(button);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Select a game mode or gear filter to analyze in Metrics.',
      );
    });

    it('disables Analyze in Metrics when only a deprecated intrinsicFrame filter is active', async () => {
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
          unfilteredTotalCount: 1,
        }),
      );
      renderLibraryRoute('?minimum=0&intrinsicFrame=303032099');

      expect(
        await screen.findByRole('button', { name: 'Analyze in Metrics' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });

    it('stays in Loadouts slot breakdown mode when slotTypeFrames facets are empty', async () => {
      const user = userEvent.setup();
      vi.mocked(getSnapshots).mockResolvedValue(
        apiOk({
          items: [],
          facets: {
            ...facets,
            kineticTypeFrames: [],
            energyTypeFrames: [],
            powerTypeFrames: [],
          },
          totalCount: 0,
          unfilteredTotalCount: 10,
        }),
      );
      const { router } = renderLibraryRoute(
        '?minimum=0&weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
      );

      await user.click(
        await screen.findByRole('button', { name: 'Gear filters, 1 active' }),
      );
      const drawer = screen.getByRole('dialog', { name: 'Gear filters' });
      expect(
        within(drawer).queryByRole('tab', { name: 'Weapon breakdown' }),
      ).not.toBeInTheDocument();
      expect(within(drawer).queryByText('0 loadouts')).not.toBeInTheDocument();
      expect(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      ).toBeDisabled();

      await user.click(
        within(drawer).getByRole('button', { name: 'Filter by Kinetic' }),
      );
      await user.click(screen.getByRole('option', { name: 'Any weapon' }));
      expect(
        within(drawer).getByRole('button', { name: 'Apply filters' }),
      ).toBeDisabled();

      await user.click(
        within(drawer).getByRole('button', { name: 'Filter by Kinetic' }),
      );
      await user.click(
        screen.getByRole('option', { name: /Hand Cannon\s*12 loadouts/ }),
      );
      const applyButton = within(drawer).getByRole('button', {
        name: 'Apply filters',
      });
      expect(applyButton).toBeEnabled();
      await user.click(applyButton);

      await waitFor(() => {
        const params = new URLSearchParams(router.state.location.search);
        expect(params.get('kineticType')).toBe('Hand Cannon');
        expect(params.has('weaponType')).toBe(false);
        expect(params.has('weaponFrame')).toBe(false);
      });
      expect(
        vi.mocked(getSnapshots).mock.calls.at(-1)?.[0].query,
      ).toMatchObject({ kineticType: 'Hand Cannon' });
      expect(
        vi.mocked(getSnapshots).mock.calls.at(-1)?.[0].query,
      ).not.toHaveProperty('weaponType');
      expect(
        vi.mocked(getSnapshots).mock.calls.at(-1)?.[0].query,
      ).not.toHaveProperty('weaponFrame');
    });

    it('hides Analyze in Metrics when ENABLE_LOADOUT_FILTERS is off', async () => {
      vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'false');
      vi.mocked(getSnapshots).mockResolvedValueOnce(
        apiOk({
          items: [olderSnapshot],
          facets,
          totalCount: 1,
          unfilteredTotalCount: 1,
        }),
      );
      renderLibraryRoute('?mode=trials&kinetic=1001');

      await screen.findByRole('heading', { name: 'My Loadouts' });
      expect(
        screen.queryByRole('link', { name: 'Analyze in Metrics' }),
      ).not.toBeInTheDocument();
    });
  });
});
