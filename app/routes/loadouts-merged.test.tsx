import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import type { ComponentProps } from 'react';
import {
  Outlet,
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router';
import {
  afterAll,
  afterEach,
  assert,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { getAuth } from '~/.server/auth';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import type { MergedLoadoutGroup, MergedLoadoutSource } from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';
import { HELMET_BUCKET, POWER_BUCKET } from '~/hooks/use-loadout';
import { getDefaultBaseUrl } from '~/lib/api-config';
import {
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';
import { makeItemSnapshot, makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import { Loadout, loader as loadoutLoader } from './loadout';
import { LoadoutDetails } from './loadout-details';
import { Loadouts, loader as libraryLoader } from './loadouts';
import { MergedBuilds, loader } from './loadouts-merged';
import { loader as profileLoader } from './profile-state';

const params = { id: 'user-1', characterId: 'char-1' };
const libraryUrl = '/profile/user-1/c/char-1/loadouts';
const reviewUrl = `${libraryUrl}/merged`;
const endpoint = `${getDefaultBaseUrl()}/users/user-1/characters/char-1/merged-loadouts`;
const auth = makeAuthResponse({ id: params.id });
const profile = makeProfile({
  id: params.id,
  characters: [makeCharacter({ id: params.characterId })],
});
const legendaryHelmet = makeItemSnapshot({ name: 'Legendary Helmet' });
const primary = makeSnapshot({
  id: 'primary',
  name: 'Current Solar',
  mergedFromIds: ['active', 'quiet'],
  loadout: {
    [HELMET_BUCKET]: legendaryHelmet,
    [POWER_BUCKET]: makeItemSnapshot({ name: 'Apex Predator' }),
  },
});
const active: MergedLoadoutSource = {
  snapshot: makeSnapshot({
    id: 'active',
    name: 'Archived Solar',
    loadout: {
      [HELMET_BUCKET]: legendaryHelmet,
      [POWER_BUCKET]: makeItemSnapshot({ name: 'Edge Transit' }),
    },
    mergedIntoId: primary.id,
  }),
  mergedAt: new Date('2026-12-17T15:00:00Z'),
  sourcePostMergeMatches: 7,
  sourcePostMergeLastPlayedAt: new Date('2026-12-26T12:00:00Z'),
  primaryPostMergeMatches: 3,
  primaryPostMergeLastPlayedAt: new Date('2026-12-23T12:00:00Z'),
  outpacingPrimary: true,
  sourceLifetimeMatches: 16,
  primaryLifetimeMatches: 10,
  exoticArmorMatch: true,
  powerWeaponMatch: false,
  armorSetBonusMatch: true,
  statDiffs: { Mobility: 10 },
};
const quiet: MergedLoadoutSource = {
  ...active,
  snapshot: makeSnapshot({ id: 'quiet', name: 'Quiet Solar' }),
  mergedAt: new Date('2026-12-24T15:00:00Z'),
  sourcePostMergeMatches: 0,
  sourcePostMergeLastPlayedAt: undefined,
  primaryPostMergeMatches: 1,
  primaryPostMergeLastPlayedAt: new Date('2026-12-27T12:00:00Z'),
  outpacingPrimary: false,
};
const group: MergedLoadoutGroup = {
  primary,
  sources: [active, quiet],
  primaryLifetimeMatches: 10,
  totalBoundMatches: 26,
  hasPostMergeActivity: true,
  hasOutpacingSource: true,
};

function json(data: object) {
  return new HttpResponse(
    JSON.stringify(data, (_key, value) =>
      typeof value === 'bigint' ? Number(value) : value,
    ),
    { headers: { 'Content-Type': 'application/json' } },
  );
}

const reviews = vi.fn(({ request }: { request: Request }) =>
  request.headers.get('Authorization') === `Bearer ${auth.accessToken}`
    ? json({ groups: [group] })
    : new HttpResponse(null, { status: 401 }),
);
const library = vi.fn(() => json({ items: [], mergedGroupCount: 1 }));

const server = setupServer(
  http.get(endpoint, reviews),
  http.get(`${getDefaultBaseUrl()}/users/user-1`, () => json(profile)),
  http.get(`${getDefaultBaseUrl()}/snapshots`, library),
  http.get(`${getDefaultBaseUrl()}/snapshots/primary`, () => json(primary)),
  http.get(`${getDefaultBaseUrl()}/snapshots/active`, () =>
    json(active.snapshot),
  ),
  http.get(`${getDefaultBaseUrl()}/snapshots/primary/similar`, () =>
    json({ items: [] }),
  ),
  http.get(`${getDefaultBaseUrl()}/snapshots/primary/sessions`, () =>
    json({ items: [] }),
  ),
);

vi.mock('~/.server/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/auth')>()),
  getAuth: vi.fn(),
}));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
beforeEach(() => {
  vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', 'true');
  vi.mocked(getAuth).mockResolvedValue(auth);
  vi.clearAllMocks();
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});

function renderRoute(initialEntry: string) {
  const router = createMemoryRouter(
    [
      {
        id: 'routes/profile-state',
        path: 'profile/:id',
        loader: ({ request }) =>
          profileLoader(makeLoaderArgs({ request, params })),
        element: <Outlet />,
        HydrateFallback: () => null,
        children: [
          {
            path: 'c/:characterId',
            children: [
              {
                path: 'loadouts',
                loader: ({ request }) =>
                  libraryLoader(makeLoaderArgs({ request, params })),
                Component: function Library() {
                  return (
                    <Loadouts
                      {...({
                        params,
                        loaderData: useLoaderData<typeof libraryLoader>(),
                      } as ComponentProps<typeof Loadouts>)}
                    />
                  );
                },
              },
              {
                path: 'loadouts/merged',
                loader: ({ request }) =>
                  loader(makeLoaderArgs({ request, params })),
                Component: MergedBuilds,
              },
              {
                id: 'routes/loadout',
                path: 'loadouts/:snapshotId',
                loader: ({ request, params: routeParams }) =>
                  loadoutLoader(
                    makeLoaderArgs({
                      request,
                      params: {
                        ...params,
                        snapshotId: routeParams.snapshotId ?? '',
                      },
                    }),
                  ),
                Component: function DetailLayout() {
                  return (
                    <Loadout
                      {...({
                        params: { ...params, snapshotId: primary.id },
                        loaderData: useLoaderData<typeof loadoutLoader>(),
                      } as ComponentProps<typeof Loadout>)}
                    />
                  );
                },
                children: [{ index: true, Component: LoadoutDetails }],
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return router;
}

it.each([
  { enabled: false, viewer: auth },
  { enabled: true, viewer: undefined },
  { enabled: true, viewer: makeAuthResponse({ id: 'other-viewer' }) },
])(
  'returns a private 404 without requesting review data when access is denied (%#)',
  async ({ enabled, viewer }) => {
    vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', String(enabled));
    vi.mocked(getAuth).mockResolvedValue(viewer);
    await expect(loader(makeLoaderArgs({ params }))).rejects.toMatchObject({
      status: 404,
    });
    expect(reviews).not.toHaveBeenCalled();
  },
);

it('returns a private 404 when the API cannot find the character', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({ message: 'Character not found' }, { status: 404 }),
    ),
  );
  await expect(loader(makeLoaderArgs({ params }))).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof Response &&
      error.status === 404 &&
      error.headers.get('Cache-Control') === PRIVATE_NO_STORE_CACHE_CONTROL,
  );
});

it('omits legendary armor from primary and archived snapshots in the loader payload', async () => {
  const { data } = await loader(makeLoaderArgs({ params }));
  expect(data.groups).toHaveLength(1);
  expect(data.groups?.[0].primary.loadout?.[HELMET_BUCKET]).toBeUndefined();
  expect(data.groups?.[0].sources).toHaveLength(2);
  expect(
    data.groups?.[0].sources[0].snapshot.loadout?.[HELMET_BUCKET],
  ).toBeUndefined();
});

it.each([
  { archivedRollId: 'legacy-roll-2', note: 'Apex Predator (Different Roll)' },
  { archivedRollId: 'legacy-roll-1', note: 'Apex Predator -> Apex Predator' },
])(
  'uses both legacy roll IDs to show the gear note "$note"',
  async ({ archivedRollId, note }) => {
    const weapon = makeItemSnapshot({
      name: 'Apex Predator',
      instanceId: '882778888',
    });
    const primaryWeapon = {
      ...weapon,
      itemProperties: { baseInfo: { instanceId: 'legacy-roll-1' } },
    };
    const archivedWeapon = {
      ...weapon,
      itemProperties: { baseInfo: { instanceId: archivedRollId } },
    };
    const snapshot = {
      ...active.snapshot,
      loadout: { [POWER_BUCKET]: archivedWeapon },
    };
    const legacyGroup: MergedLoadoutGroup = {
      ...group,
      primary: { ...primary, loadout: { [POWER_BUCKET]: primaryWeapon } },
      sources: [{ ...active, snapshot }],
    };
    server.use(http.get(endpoint, () => json({ groups: [legacyGroup] })));

    renderRoute(reviewUrl);
    expect(
      await screen.findByText(`Different Power Weapon · ${note}`),
    ).toBeVisible();
  },
);

it('uses the library count without an aggregate request, then compares each source over its merge window', async () => {
  const user = userEvent.setup();
  renderRoute(libraryUrl);
  const entry = await screen.findByRole('link', { name: 'Merged Builds (1)' });
  expect(library).toHaveBeenCalledTimes(1);
  expect(reviews).not.toHaveBeenCalled();
  await user.click(entry);
  expect(
    await screen.findByRole('heading', { name: 'Current Solar' }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Played since merge' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    screen.queryByRole('heading', { name: 'Quiet Solar' }),
  ).not.toBeInTheDocument();
  expect(screen.getByText('Played more than primary')).toBeVisible();
  expect(screen.getByText('Edge Transit', { exact: true })).toBeVisible();
  expect(screen.getByText(/Different Power Weapon/)).toBeVisible();
  expect(screen.getByText('Mobility +10')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'All merged builds' }));

  for (const [name, mergedOn, archivedUsage, primaryUsage] of [
    [
      'Archived Solar',
      'Dec 17, 2026',
      ['7 matches since merge', 'Last played Dec 26, 2026'],
      ['3 matches since merge', 'Last played Dec 23, 2026'],
    ],
    [
      'Quiet Solar',
      'Dec 24, 2026',
      ['0 matches since merge', 'Last played —'],
      ['1 match since merge', 'Last played Dec 27, 2026'],
    ],
  ] as const) {
    const heading = screen.getByRole('heading', { name });
    expect(heading).toBeVisible();
    const source = heading.parentElement?.parentElement?.parentElement;
    assert(source);
    const build = within(source);
    expect(build.getByText(mergedOn)).toBeVisible();
    for (const [label, [count, lastPlayed]] of [
      ['Archived source activity', archivedUsage],
      ['Primary loadout activity', primaryUsage],
    ] as const) {
      const activity = build.getByText(label).parentElement;
      assert(activity);
      const [countDefinition, lastPlayedDefinition] =
        within(activity).getAllByRole('definition');
      expect(countDefinition.textContent).toBe(count);
      expect(lastPlayedDefinition.textContent).toBe(lastPlayed);
    }
  }
  expect(reviews).toHaveBeenCalledTimes(1);
});

it.each([
  { enabled: false, viewer: auth, count: 1 },
  { enabled: true, viewer: undefined, count: 1 },
  { enabled: true, viewer: makeAuthResponse({ id: 'other-viewer' }), count: 1 },
  { enabled: true, viewer: auth, count: 0 },
])(
  'hides the library control outside the enabled owner journey (%#)',
  async ({ enabled, viewer, count }) => {
    vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', String(enabled));
    vi.mocked(getAuth).mockResolvedValue(viewer);
    server.use(
      http.get(`${getDefaultBaseUrl()}/snapshots`, () =>
        json({ items: [], mergedGroupCount: count }),
      ),
    );
    renderRoute(libraryUrl);
    await screen.findByRole('heading', { name: /Loadouts/ });
    expect(
      screen.queryByRole('link', { name: /Merged Builds/ }),
    ).not.toBeInTheDocument();
    expect(reviews).not.toHaveBeenCalled();
  },
);

it('follows the existing archived URL redirect and links primary details to their archived sources', async () => {
  const user = userEvent.setup();
  const router = renderRoute(`${libraryUrl}/active`);
  const entry = await screen.findByRole('link', {
    name: 'Review Merged Sources',
  });
  expect(router.state.location.pathname).toBe(`${libraryUrl}/primary`);
  await user.click(entry);
  expect(
    await screen.findByRole('heading', { name: 'Quiet Solar' }),
  ).toBeVisible();
  expect(router.state.location).toMatchObject({
    pathname: reviewUrl,
    hash: '#merged-primary',
  });
});

it.each([
  { enabled: false, viewer: auth },
  { enabled: true, viewer: makeAuthResponse({ id: 'other-viewer' }) },
])(
  'hides the primary detail control outside the enabled owner journey (%#)',
  async ({ enabled, viewer }) => {
    vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', String(enabled));
    vi.mocked(getAuth).mockResolvedValue(viewer);
    renderRoute(`${libraryUrl}/primary`);
    await screen.findByRole('heading', { name: 'Weapons' });
    expect(
      screen.queryByRole('link', { name: 'Review Merged Sources' }),
    ).not.toBeInTheDocument();
  },
);

it('defaults to all merged builds when no sources have post-merge activity and still supports the empty filter state', async () => {
  server.use(
    http.get(endpoint, () =>
      json({
        groups: [{ ...group, sources: [quiet], hasPostMergeActivity: false }],
      }),
    ),
  );
  const user = userEvent.setup();
  renderRoute(reviewUrl);
  expect(await screen.findByRole('heading', { name: 'Quiet Solar' })).toBeVisible();
  expect(screen.getByText(/showing all merged builds/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'All merged builds' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: 'Played since merge' }));
  expect(
    await screen.findByText('No archived sources played since merge'),
  ).toBeVisible();
  await user.click(
    screen.getByRole('button', { name: 'Show all merged builds' }),
  );
  expect(screen.getByRole('heading', { name: 'Quiet Solar' })).toBeVisible();
  expect(
    screen.getByText('0', { selector: 'strong' }).closest('dd'),
  ).toHaveTextContent('0 matches since merge');
});

it('shows an unavailable comparison window for a legacy merge without a date', async () => {
  server.use(
    http.get(endpoint, () =>
      json({
        groups: [{ ...group, sources: [{ ...active, mergedAt: undefined }] }],
      }),
    ),
  );
  renderRoute(`${reviewUrl}?view=all`);
  expect(await screen.findByText('Merge date unavailable')).toBeVisible();
  expect(
    screen.getByText('Post-merge comparison window unavailable'),
  ).toBeVisible();
  expect(screen.queryByText(/matches since merge/)).not.toBeInTheDocument();
  expect(
    screen.queryByText('Played more than primary'),
  ).not.toBeInTheDocument();
});

it('recovers from an API error and shows a distinct empty state when there are no merges', async () => {
  let failed = false;
  server.use(
    http.get(endpoint, () => {
      if (failed) return json({ groups: [] });
      failed = true;
      return new HttpResponse(null, { status: 500 });
    }),
  );
  const user = userEvent.setup();
  renderRoute(reviewUrl);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load merged builds',
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(
    await screen.findByRole('heading', { name: 'No merged builds' }),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Show all merged builds' }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'All merged builds' }));
  expect(
    screen.getByRole('heading', { name: 'No merged builds' }),
  ).toBeVisible();
});
