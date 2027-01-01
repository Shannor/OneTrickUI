import type { RouteConfig } from '@react-router/dev/routes';
import {
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import type { ComponentProps } from 'react';
import {
  Outlet,
  type RouteObject,
  RouterProvider,
  createMemoryRouter,
  data,
  matchRoutes,
  useLoaderData,
} from 'react-router';
import { Toaster } from 'sonner';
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
import routes from '~/routes';
import {
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';
import { makeItemSnapshot, makeSnapshot } from '~/test/loadout-fixtures';
import {
  makeActionArgs,
  makeFormRequest,
  makeLoaderArgs,
} from '~/test/router-helpers';

import {
  Loadout,
  loader as loadoutLoader,
  shouldRevalidate as shouldRevalidateLoadout,
} from './loadout';
import { LoadoutDetails } from './loadout-details';
import {
  LoadoutMerged,
  action,
  clientAction,
  loader,
  shouldRevalidate,
} from './loadout-merged';
import { Loadouts, loader as libraryLoader } from './loadouts';
import { loader as profileLoader } from './profile-state';

const params = { id: 'user-1', characterId: 'char-1' };
const libraryUrl = '/profile/user-1/c/char-1/loadouts';
const detailUrl = `${libraryUrl}/primary`;
const reviewUrl = `${detailUrl}/merged`;
const reviewParams = { ...params, snapshotId: 'primary' };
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
  isFocused: true,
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

const unrelatedGroup = {
  ...group,
  primary: makeSnapshot({ id: 'unrelated' }),
  sources: [
    {
      ...active,
      snapshot: makeSnapshot({
        id: 'unrelated-source',
        name: 'Unrelated Build',
      }),
    },
  ],
};

function json(data: object) {
  return new HttpResponse(
    JSON.stringify(data, (_key, value) =>
      typeof value === 'bigint' ? Number(value) : value,
    ),
    { headers: { 'Content-Type': 'application/json' } },
  );
}

function holdResponse() {
  let resolve: ((response: ReturnType<typeof json>) => void) | undefined;
  const promise = new Promise<ReturnType<typeof json>>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

const reviews = vi.fn(({ request }: { request: Request }) =>
  request.headers.get('Authorization') === `Bearer ${auth.accessToken}`
    ? json({ groups: [unrelatedGroup, group] })
    : new HttpResponse(null, { status: 401 }),
);
const library = vi.fn(() => json({ items: [primary], mergedGroupCount: 1 }));

const server = setupServer(
  http.get(endpoint, reviews),
  http.get(`${getDefaultBaseUrl()}/users/user-1`, () => json(profile)),
  http.get(`${getDefaultBaseUrl()}/snapshots`, library),
  http.get(`${getDefaultBaseUrl()}/snapshots/primary`, () => json(primary)),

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
  vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', undefined);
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
        element: (
          <>
            <Outlet />
            <Toaster />
          </>
        ),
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
                id: 'routes/loadout',
                path: 'loadouts/:snapshotId',
                shouldRevalidate: shouldRevalidateLoadout,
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
                  const loaderData = useLoaderData<typeof loadoutLoader>();
                  return (
                    <Loadout
                      {...({
                        params: {
                          ...params,
                          snapshotId: loaderData.snapshot?.id ?? primary.id,
                        },
                        loaderData,
                      } as ComponentProps<typeof Loadout>)}
                    />
                  );
                },
                children: [
                  { index: true, Component: LoadoutDetails },
                  {
                    path: 'merged',
                    loader: ({ request, params: routeParams }) =>
                      loader(
                        makeLoaderArgs({
                          request,
                          params: {
                            ...params,
                            snapshotId: routeParams.snapshotId ?? '',
                          },
                        }),
                      ),
                    action: async ({ request, params: routeParams }) => {
                      const args = makeActionArgs({
                        request,
                        params: {
                          ...params,
                          snapshotId: routeParams.snapshotId ?? '',
                        },
                      });
                      const result = await action(args);
                      const clientResult = await clientAction({
                        ...args,
                        serverAction: async () => result.data,
                      });
                      return clientResult instanceof Response
                        ? clientResult
                        : data(clientResult, result.init ?? undefined);
                    },
                    shouldRevalidate,
                    Component: LoadoutMerged,
                  },
                ],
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

it('returns a private 404 without loading merged sources when the primary snapshot is missing', async () => {
  server.use(
    http.get(`${getDefaultBaseUrl()}/snapshots/primary`, () =>
      HttpResponse.json({ message: 'Snapshot not found' }, { status: 404 }),
    ),
  );
  await expect(
    loader(makeLoaderArgs({ params: reviewParams })),
  ).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof Response &&
      error.status === 404 &&
      error.headers.get('Cache-Control') === PRIVATE_NO_STORE_CACHE_CONTROL,
  );
  expect(reviews).not.toHaveBeenCalled();
});

it('returns a private 404 when the API cannot find the character', async () => {
  server.use(
    http.get(endpoint, () =>
      HttpResponse.json({ message: 'Character not found' }, { status: 404 }),
    ),
  );
  await expect(
    loader(makeLoaderArgs({ params: reviewParams })),
  ).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof Response &&
      error.status === 404 &&
      error.headers.get('Cache-Control') === PRIVATE_NO_STORE_CACHE_CONTROL,
  );
});

it('omits legendary armor from primary and archived snapshots in the loader payload', async () => {
  const { data } = await loader(makeLoaderArgs({ params: reviewParams }));
  expect(data.review?.primary.loadout?.[HELMET_BUCKET]).toBeUndefined();
  expect(data.review?.sources).toHaveLength(2);
  expect(
    data.review?.sources[0].snapshot.loadout?.[HELMET_BUCKET],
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
    await userEvent.click(
      await screen.findByRole('button', { name: /Archived Solar/ }),
    );
    expect(
      await screen.findByText(`Different Power Weapon · ${note}`),
    ).toBeVisible();
  },
);

it('opens a loadout from the library and compares its archived sources on demand', async () => {
  const user = userEvent.setup();
  const router = renderRoute(libraryUrl);
  expect(await screen.findByText('Current Solar')).toBeVisible();
  expect(library).toHaveBeenCalledTimes(1);
  expect(
    screen.queryByRole('link', { name: /Merged Builds/ }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByText('Current Solar'));
  const entry = await screen.findByRole('tab', { name: /Merged\s*2/ });
  expect(reviews).not.toHaveBeenCalled();

  const response = holdResponse();
  server.use(http.get(endpoint, () => response.promise, { once: true }));
  await user.click(entry);
  expect(await screen.findByText('Loading archived sources…')).toHaveRole(
    'status',
  );
  expect(
    screen.queryByRole('button', { name: /Archived Solar/ }),
  ).not.toBeInTheDocument();
  response.resolve?.(json({ groups: [unrelatedGroup, group] }));
  const archived = await screen.findByRole('button', {
    name: /Archived Solar/,
  });
  expect(
    screen.queryByText('Loading archived sources…'),
  ).not.toBeInTheDocument();
  const inactive = screen.getByRole('button', { name: /Quiet Solar/ });
  expect(entry).toHaveAttribute('aria-selected', 'true');
  expect(router.state.location.pathname).toBe(reviewUrl);
  expect(archived).toHaveAttribute('aria-expanded', 'false');
  expect(inactive).toHaveAttribute('aria-expanded', 'false');
  expect(within(archived).getByText('Dec 17, 2026')).toBeVisible();
  expect(within(archived).getByText('Played more than primary')).toBeVisible();
  expect(
    within(inactive).queryByText('Played more than primary'),
  ).not.toBeInTheDocument();
  expect(screen.queryByText('Unrelated Build')).not.toBeInTheDocument();
  expect(
    screen.queryByText('Archived source activity'),
  ).not.toBeInTheDocument();

  await user.click(archived);
  expect(archived).toHaveAttribute('aria-expanded', 'true');
  expect(inactive).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('Edge Transit', { exact: true })).toBeVisible();
  expect(screen.getByText(/Different Power Weapon/)).toBeVisible();
  expect(screen.getByText('Mobility +10')).toBeVisible();

  for (const [label, count, lastPlayed] of [
    [
      'Archived source activity',
      '7 matches since merge',
      'Last played Dec 26, 2026',
    ],
    [
      'Primary loadout activity',
      '3 matches since merge',
      'Last played Dec 23, 2026',
    ],
  ]) {
    const activity = screen.getByText(label).parentElement;
    assert(activity);
    const definitions = within(activity).getAllByRole('definition');
    expect(definitions.map((definition) => definition.textContent)).toEqual([
      count,
      lastPlayed,
    ]);
  }

  await user.click(archived);
  expect(archived).toHaveAttribute('aria-expanded', 'false');
  await user.click(inactive);
  expect(
    screen.getByText('0', { selector: 'strong' }).closest('dd'),
  ).toHaveTextContent('0 matches since merge');
  expect(
    screen.getByText(
      'Post-merge activity includes matches played after tracking began.',
    ),
  ).toBeVisible();
  await user.click(screen.getByRole('tab', { name: 'Loadout' }));
  expect(await screen.findByRole('heading', { name: 'Weapons' })).toBeVisible();
  expect(router.state.location.pathname).toBe(detailUrl);
});

function toRouteObjects(config: Awaited<RouteConfig>): RouteObject[] {
  return config.map(({ path, index, children }) =>
    index
      ? { path, index }
      : { path, children: children && toRouteObjects(children) },
  );
}

it('registers Merged as a detail tab and drops the standalone route', async () => {
  const routeObjects = toRouteObjects(await routes);
  expect(matchRoutes(routeObjects, reviewUrl)?.at(-1)?.route.path).toBe(
    'merged',
  );
  expect(
    matchRoutes(routeObjects, `${libraryUrl}/merged`)?.at(-1)?.params
      .snapshotId,
  ).toBe('merged');
});

it.each([
  { flag: 'false', viewer: auth },
  { flag: undefined, viewer: undefined },
  {
    flag: undefined,
    viewer: makeAuthResponse({ id: 'other-viewer' }),
  },
])(
  'hides the Merged tab and denies direct access outside the enabled owner journey (%#)',
  async ({ flag, viewer }) => {
    vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', flag);
    vi.mocked(getAuth).mockResolvedValue(viewer);
    renderRoute(detailUrl);
    await screen.findByRole('heading', { name: 'Weapons' });
    expect(
      screen.queryByRole('tab', { name: /Merged/ }),
    ).not.toBeInTheDocument();
    await expect(
      loader(makeLoaderArgs({ params: reviewParams })),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof Response &&
        error.status === 404 &&
        error.headers.get('Cache-Control') === PRIVATE_NO_STORE_CACHE_CONTROL,
    );
    expect(reviews).not.toHaveBeenCalled();
  },
);

it('shows an unavailable comparison window for a legacy merge without a date', async () => {
  server.use(
    http.get(endpoint, () =>
      json({
        groups: [{ ...group, sources: [{ ...active, mergedAt: undefined }] }],
      }),
    ),
  );
  renderRoute(reviewUrl);
  await userEvent.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  expect(screen.getByText('Merge date unavailable')).toBeVisible();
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
    'Unable to load archived sources',
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(
    await screen.findByRole('heading', { name: 'No archived sources' }),
  ).toBeVisible();
});

it.each([
  { failure: 'a 503', response: () => new HttpResponse(null, { status: 503 }) },
  { failure: 'a network error', response: () => HttpResponse.error() },
])(
  'keeps the loadout tabs visible and retries when the snapshot lookup hits $failure',
  async ({ response }) => {
    const user = userEvent.setup();
    renderRoute(detailUrl);
    const mergedTab = await screen.findByRole('tab', { name: /Merged\s*2/ });

    server.use(
      http.get(`${getDefaultBaseUrl()}/snapshots/primary`, response, {
        once: true,
      }),
    );

    await user.click(mergedTab);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load archived sources',
    );
    expect(screen.getByRole('tab', { name: 'Loadout' })).toBeVisible();
    expect(mergedTab).toHaveAttribute('aria-selected', 'true');
    expect(reviews).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('button', { name: /Archived Solar/ }),
    ).toBeVisible();
  },
);

it('keeps Restore open and requires a group refresh after a conflict before retrying', async () => {
  const baseUrl = getDefaultBaseUrl();
  const restored = { ...active.snapshot, mergedIntoId: undefined };
  let didRestore = false;
  let finishFailure: (() => void) | undefined;
  const failure = new Promise<void>((resolve) => {
    finishFailure = resolve;
  });
  const firstAttempt = vi.fn(async () => {
    await failure;
    return HttpResponse.json({ message: 'Snapshot changed' }, { status: 409 });
  });
  const restore = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get('Authorization')).toBe(
      `Bearer ${auth.accessToken}`,
    );
    didRestore = true;
    return json(restored);
  });
  server.use(
    http.get(`${baseUrl}/snapshots/primary`, () =>
      json(didRestore ? { ...primary, mergedFromIds: ['quiet'] } : primary),
    ),
    http.get(`${baseUrl}/snapshots/active`, () =>
      json(didRestore ? restored : active.snapshot),
    ),
    http.get(`${baseUrl}/snapshots/active/similar`, () => json({ items: [] })),
    http.get(`${baseUrl}/snapshots/active/sessions`, () => json({ items: [] })),
    http.get(endpoint, () =>
      json({ groups: [didRestore ? { ...group, sources: [quiet] } : group] }),
    ),
    http.post(`${baseUrl}/snapshots/active/restore`, firstAttempt, {
      once: true,
    }),
    http.post(`${baseUrl}/snapshots/active/restore`, restore),
  );

  const user = userEvent.setup();
  const router = renderRoute(reviewUrl);
  await user.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Restore Loadout' }));
  const dialog = within(
    screen.getByRole('dialog', { name: 'Restore Loadout' }),
  );
  expect(dialog.getByText('16').parentElement).toHaveTextContent(
    '16 attributed matches',
  );
  expect(dialog.getByText(/stay merged under Current Solar/)).toBeVisible();
  expect(dialog.getByText('Quiet Solar')).toBeVisible();

  await user.click(dialog.getByRole('button', { name: 'Confirm Restore' }));
  expect(
    await dialog.findByRole('button', { name: 'Restoring…' }),
  ).toBeDisabled();
  expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeVisible();

  finishFailure?.();
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Snapshot changed Refresh the merged group before trying again.',
  );
  const confirm = dialog.getByRole('button', { name: 'Confirm Restore' });
  expect(confirm).toBeDisabled();
  const refresh = holdResponse();
  server.use(http.get(endpoint, () => refresh.promise, { once: true }));
  await user.click(
    dialog.getByRole('button', { name: 'Refresh merged group' }),
  );
  expect(
    await dialog.findByRole('button', { name: 'Refreshing…' }),
  ).toBeDisabled();
  expect(confirm).toBeDisabled();
  expect(restore).not.toHaveBeenCalled();
  refresh.resolve?.(
    json({
      groups: [
        {
          ...group,
          sources: [{ ...active, sourceLifetimeMatches: 22 }],
        },
      ],
    }),
  );
  expect(await dialog.findByText('22')).toBeVisible();
  expect(
    dialog.getByText('This is the last archived source in the group.'),
  ).toBeVisible();
  await waitFor(() => expect(confirm).toBeEnabled());

  const closed = waitForElementToBeRemoved(() =>
    screen.queryByRole('dialog', { name: 'Restore Loadout' }),
  );
  await user.click(confirm);
  await closed;
  await screen.findByText('Archived Solar restored');
  expect(
    screen.queryByRole('button', { name: /Archived Solar/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Quiet Solar/ })).toBeVisible();
  expect(restore).toHaveBeenCalledOnce();
  screen.getByRole('link', { name: 'Open loadout' }).focus();
  await user.keyboard('{Enter}');
  expect(router.state.location.pathname).toBe(`${libraryUrl}/active`);
});

it('requires fresh group data before confirming again after an uncertain restore', async () => {
  const baseUrl = getDefaultBaseUrl();
  const restore = vi.fn(() => new HttpResponse(null, { status: 500 }));
  server.use(
    http.get(`${baseUrl}/snapshots/active`, () => json(active.snapshot)),
    http.post(`${baseUrl}/snapshots/active/restore`, restore),
  );

  const user = userEvent.setup();
  renderRoute(reviewUrl);
  await user.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Restore Loadout' }));
  const dialog = within(
    screen.getByRole('dialog', { name: 'Restore Loadout' }),
  );
  const confirm = dialog.getByRole('button', { name: 'Confirm Restore' });
  await user.click(confirm);
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'The update may already have applied.',
  );
  expect(confirm).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog', { name: 'Restore Loadout' })).toBeVisible();

  const refresh = holdResponse();
  server.use(http.get(endpoint, () => refresh.promise, { once: true }));
  await user.click(
    dialog.getByRole('button', { name: 'Refresh merged group' }),
  );
  expect(
    await dialog.findByRole('button', { name: 'Refreshing…' }),
  ).toBeDisabled();
  expect(confirm).toBeDisabled();
  expect(restore).toHaveBeenCalledOnce();
  refresh.resolve?.(
    json({
      groups: [
        {
          ...group,
          sources: [{ ...active, sourceLifetimeMatches: 18 }, quiet],
        },
      ],
    }),
  );
  expect(await dialog.findByText('18')).toBeVisible();
  expect(confirm).toBeEnabled();
});

it('requires a fresh group before confirming Make Primary again after an API conflict', async () => {
  const baseUrl = getDefaultBaseUrl();
  const promote = vi.fn(() =>
    HttpResponse.json({ message: 'Snapshot changed' }, { status: 409 }),
  );
  server.use(
    http.get(`${baseUrl}/snapshots/active`, () => json(active.snapshot)),
    http.post(`${baseUrl}/snapshots/active/make-primary`, promote),
  );

  const user = userEvent.setup();
  renderRoute(reviewUrl);
  await user.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Make Primary' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Make Primary' }));
  const confirm = dialog.getByRole('button', { name: 'Confirm Make Primary' });
  await user.click(confirm);
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Snapshot changed Refresh the merged group before trying again.',
  );
  expect(confirm).toBeDisabled();

  const refresh = holdResponse();
  server.use(http.get(endpoint, () => refresh.promise, { once: true }));
  await user.click(
    dialog.getByRole('button', { name: 'Refresh merged group' }),
  );
  expect(
    await dialog.findByRole('button', { name: 'Refreshing…' }),
  ).toBeDisabled();
  expect(confirm).toBeDisabled();
  expect(promote).toHaveBeenCalledOnce();

  refresh.resolve?.(
    json({
      groups: [
        {
          ...group,
          primary: { ...primary, isFocused: false },
          sources: [active],
          totalBoundMatches: 30,
        },
      ],
    }),
  );
  expect(await dialog.findByText('30')).toBeVisible();
  expect(dialog.queryByText(/Focus will move/)).not.toBeInTheDocument();
  expect(dialog.queryByText('Quiet Solar')).not.toBeInTheDocument();
  expect(confirm).toBeEnabled();
});

it('requires a fresh group when pre-flight source check returns 409', async () => {
  const baseUrl = getDefaultBaseUrl();
  server.use(
    http.get(`${baseUrl}/snapshots/active`, () =>
      json({ ...active.snapshot, mergedIntoId: 'other-primary' }),
    ),
  );

  const user = userEvent.setup();
  renderRoute(reviewUrl);
  await user.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Make Primary' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Make Primary' }));
  const confirm = dialog.getByRole('button', { name: 'Confirm Make Primary' });
  await user.click(confirm);

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    /This loadout is no longer available in this merged group\./,
  );
  expect(
    dialog.getByRole('button', { name: 'Refresh merged group' }),
  ).toBeVisible();
  expect(confirm).toBeDisabled();
});

it('promotes an archived source and navigates to its refreshed group', async () => {
  const baseUrl = getDefaultBaseUrl();
  const promoted = {
    ...active.snapshot,
    mergedIntoId: undefined,
    mergedFromIds: ['primary', 'quiet'],
    isFocused: true,
  };
  const archived = {
    ...primary,
    mergedFromIds: undefined,
    mergedIntoId: 'active',
    isFocused: false,
  };
  let didPromote = false;
  const promote = vi.fn(({ request }: { request: Request }) => {
    expect(request.headers.get('Authorization')).toBe(
      `Bearer ${auth.accessToken}`,
    );
    didPromote = true;
    return json(promoted);
  });
  server.use(
    http.get(`${baseUrl}/snapshots/active`, () =>
      json(didPromote ? promoted : active.snapshot),
    ),
    http.get(`${baseUrl}/snapshots/active/similar`, () => json({ items: [] })),
    http.get(`${baseUrl}/snapshots/active/sessions`, () => json({ items: [] })),
    http.get(endpoint, () =>
      json({
        groups: [
          didPromote
            ? {
                ...group,
                primary: promoted,
                sources: [{ ...active, snapshot: archived }, quiet],
              }
            : group,
        ],
      }),
    ),
    http.post(`${baseUrl}/snapshots/active/make-primary`, promote),
  );

  const user = userEvent.setup();
  const router = renderRoute(reviewUrl);
  await user.click(
    await screen.findByRole('button', { name: /Archived Solar/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Make Primary' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Make Primary' }));
  expect(dialog.getByText('26').parentElement).toHaveTextContent('26 matches');
  expect(
    dialog.getByText(/Focus will move from Current Solar to Archived Solar/),
  ).toBeVisible();
  expect(dialog.getByText(/stay merged under Archived Solar/)).toBeVisible();
  expect(dialog.getByText('Quiet Solar')).toBeVisible();
  await user.click(
    dialog.getByRole('button', { name: 'Confirm Make Primary' }),
  );

  expect(
    await screen.findByText('Archived Solar is now primary'),
  ).toBeVisible();
  expect(
    await screen.findByRole('button', { name: /Current Solar/ }),
  ).toBeVisible();
  expect(router.state.location.pathname).toBe(`${libraryUrl}/active/merged`);
  expect(promote).toHaveBeenCalledOnce();
});

it.each([
  { flag: 'false', viewer: auth },
  { flag: undefined, viewer: undefined },
  { flag: undefined, viewer: makeAuthResponse({ id: 'other-viewer' }) },
])(
  'rejects archived-source mutations outside the enabled owner journey (%#)',
  async ({ flag, viewer }) => {
    vi.stubEnv('ENABLE_MERGED_BUILD_REVIEW', flag);
    vi.mocked(getAuth).mockResolvedValue(viewer);
    const mutation = vi.fn();
    server.use(
      http.post(`${getDefaultBaseUrl()}/snapshots/active/restore`, mutation),
    );
    const result = await action(
      makeActionArgs({
        request: makeFormRequest(`http://localhost${reviewUrl}`, {
          operation: 'restore',
          sourceId: 'active',
        }),
        params: reviewParams,
      }),
    );
    expect(result.init?.status).toBe(404);
    expect(mutation).not.toHaveBeenCalled();
  },
);
