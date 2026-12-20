import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFixtureAuth, getAuth } from '~/.server/auth';
import { type CharacterSnapshot, getSnapshot, getSnapshots } from '~/api';
import { apiOk, makeCharacter, makeProfile } from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import { Loadouts, loader, shouldRevalidate } from './loadouts';

type LoadoutsProps = ComponentProps<typeof Loadouts>;

const DEFAULT_PARAMS = { id: 'user-1', characterId: 'char-1' };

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
const mockUseNavigationState = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useProfileData: () => mockUseProfileData(),
  useNavigationState: () => mockUseNavigationState(),
}));

vi.mock('~/.server/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/auth')>()),
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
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
    mockUseNavigationState.mockReturnValue({
      scope: 'idle',
      isNavigating: false,
      isCrossRoute: false,
      isSameRoute: false,
      isSubTab: false,
      isScopedPending: false,
      nextLocation: undefined,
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

  it('shows a non-blocking updating indicator and marks the loadout list aria-busy during same-route filter transitions', () => {
    mockUseNavigationState.mockReturnValue({
      scope: 'same-route',
      isNavigating: true,
      isCrossRoute: false,
      isSameRoute: true,
      isSubTab: false,
      isScopedPending: true,
      nextLocation: { pathname: '/loadouts', search: '?mode=trials' },
    });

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
          path: '/loadouts',
          element: <Loadouts {...props} />,
        },
      ],
      { initialEntries: ['/loadouts'] },
    );

    const { container } = render(<RouterProvider router={router} />);

    expect(screen.getByRole('status')).toHaveTextContent('Updating…');
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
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
});
