import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  type RouteObject,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as mergeLoadoutAction } from '~/actions/merge-loadout';
import {
  type CharacterSnapshot,
  type SessionLoadout,
  getSnapshot,
  mergeSnapshots,
} from '~/api';
import { LoadoutCompareStore } from '~/components/loadout-compare-store';
import { MergeLoadoutDialog } from '~/components/merge-loadout-dialog';
import {
  ENERGY_BUCKET,
  type ItemSnapshotWithLegacyProps,
  KINETIC_BUCKET,
  SUBCLASS_BUCKET,
  areSnapshotsCompatible,
  effectiveInstanceId,
} from '~/hooks/use-loadout';
import { CharacterComparison } from '~/layouts/character-layout';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarityGearComparison,
  makeSnapshot,
} from '~/test/loadout-fixtures';
import { makeActionArgs, makeLoaderArgs } from '~/test/router-helpers';
import {
  makeSession,
  makeSessionLoadout,
  makeSessionLoadoutWeapon,
} from '~/test/session-fixtures';

import { SessionLoadouts, loader } from './session-loadouts';

type SessionLoadoutsProps = ComponentProps<typeof SessionLoadouts>;

const DEFAULT_PARAMS: SessionLoadoutsProps['params'] = {
  id: 'user-1',
  characterId: 'char-1',
  sessionId: 'sess-1',
};

function makeSessionLoadoutsProps(
  params: SessionLoadoutsProps['params'] = DEFAULT_PARAMS,
): SessionLoadoutsProps {
  return {
    params,
    loaderData: { compareSelection: undefined },
  } as SessionLoadoutsProps;
}

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

async function selectCompatibleOption(
  user: ReturnType<typeof userEvent.setup>,
  optionTextMatch: RegExp,
) {
  const trigger = screen.getByRole('combobox');
  trigger.focus();
  await user.keyboard('{ArrowDown}');
  await user.click(screen.getByRole('option', { name: optionTextMatch }));
}

afterEach(() => vi.unstubAllEnvs());

const mockUseSessionData = vi.fn();
const mockUseProfileData = vi.fn();

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));

vi.mock('~/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api')>()),
  getSnapshot: vi.fn(),
  mergeSnapshots: vi.fn(),
}));

vi.mock('~/hooks/use-route-loaders', () => ({
  useSessionData: () => mockUseSessionData(),
  useProfileData: () => mockUseProfileData(),
}));

function makeLoadoutSnapshot({
  id,
  name,
  kineticName = 'Rose',
  kineticInstanceId = '6917529000000000001',
  kineticTopInstanceId,
  kineticUseItemProperties = false,
  energyName = 'Matador 64',
  energyInstanceId = '6917529000000000002',
  subclassName = 'Solar Hunter',
  subclassHash = 3284755031n,
}: {
  id: string;
  name: string;
  kineticName?: string;
  kineticInstanceId?: string;
  kineticTopInstanceId?: string;
  kineticUseItemProperties?: boolean;
  energyName?: string;
  energyInstanceId?: string;
  subclassName?: string;
  subclassHash?: bigint;
}): CharacterSnapshot {
  const kineticHash = 111111n;
  const energyHash = 222222n;

  const kineticItem: ItemSnapshotWithLegacyProps = {
    ...makeItemSnapshot({
      itemHash: kineticHash,
      instanceId: kineticTopInstanceId ?? kineticInstanceId,
      name: kineticName,
      bucketHash: BigInt(KINETIC_BUCKET),
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: kineticName,
          itemHash: kineticHash,
          bucketHash: BigInt(KINETIC_BUCKET),
          instanceId: kineticUseItemProperties
            ? String(kineticHash)
            : kineticInstanceId,
          tierType: 5,
          tierTypeName: 'Legendary',
        }),
      }),
    }),
    ...(kineticUseItemProperties
      ? {
          itemProperties: {
            baseInfo: {
              instanceId: kineticInstanceId,
            },
          },
        }
      : {}),
  };

  return makeSnapshot({
    id,
    name,
    hash: `hash-${id}`,
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    loadout: {
      [KINETIC_BUCKET]: kineticItem,
      [ENERGY_BUCKET]: makeItemSnapshot({
        itemHash: energyHash,
        instanceId: energyInstanceId,
        name: energyName,
        bucketHash: BigInt(ENERGY_BUCKET),
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: energyName,
            itemHash: energyHash,
            bucketHash: BigInt(ENERGY_BUCKET),
            instanceId: energyInstanceId,
            tierType: 5,
            tierTypeName: 'Legendary',
          }),
        }),
      }),
      [SUBCLASS_BUCKET]: makeItemSnapshot({
        itemHash: subclassHash,
        instanceId: String(subclassHash),
        name: subclassName,
        bucketHash: BigInt(SUBCLASS_BUCKET),
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: subclassName,
            itemHash: subclassHash,
            bucketHash: BigInt(SUBCLASS_BUCKET),
            instanceId: String(subclassHash),
            tierType: 2,
            tierTypeName: 'Basic',
          }),
        }),
      }),
    },
  });
}

function toLoadout(snapshot: CharacterSnapshot): SessionLoadout {
  return makeSessionLoadout({
    id: snapshot.id,
    name: snapshot.name ?? '',
    characterId: snapshot.characterId,
    weapons: [KINETIC_BUCKET, ENERGY_BUCKET].map((bucket) => {
      const weapon = snapshot.loadout[bucket];
      return makeSessionLoadoutWeapon({
        bucketHash: BigInt(bucket),
        itemHash: weapon.itemHash,
        instanceId: effectiveInstanceId(weapon),
        name: weapon.name,
      });
    }),
    subclass: {
      itemHash: snapshot.loadout[SUBCLASS_BUCKET].itemHash,
      name: snapshot.loadout[SUBCLASS_BUCKET].name,
    },
    stats: [{ name: 'Mobility', value: 100 }],
  });
}

describe('Session Loadouts comparison loader', () => {
  const savedLink = () =>
    makeLoaderArgs({
      params: DEFAULT_PARAMS,
      request: new Request(
        'https://example.com/profile/user-1/c/char-1/sessions/sess-1/loadouts?compare=unavailable,valid',
      ),
    });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', 'true');
  });

  it.each([
    ['anonymous visitor', undefined],
    ['another player', makeAuthResponse({ id: 'other-user' })],
  ])('skips snapshot lookups for %s', async (_viewer, auth) => {
    vi.mocked(getAuth).mockResolvedValueOnce(auth);

    await expect(loader(savedLink())).resolves.toEqual({
      compareSelection: [],
    });
    expect(getSnapshot).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a different account',
      makeSnapshot({ id: 'unavailable', userId: 'other-user' }),
    ],
    ['a different snapshot ID', makeSnapshot({ id: 'unexpected' })],
    ['an upstream API error', undefined],
    ['a rejected lookup', new Error('Connection lost')],
  ])('keeps a valid build alongside %s', async (_case, snapshot) => {
    const valid = makeSnapshot({ id: 'valid', name: 'Available Build' });
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    if (snapshot instanceof Error) {
      vi.mocked(getSnapshot).mockRejectedValueOnce(snapshot);
    } else {
      vi.mocked(getSnapshot).mockResolvedValueOnce(
        snapshot ? apiOk(snapshot) : apiError(makeOneTrickError(), 503),
      );
    }
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(valid));

    await expect(loader(savedLink())).resolves.toEqual({
      compareSelection: [{ id: valid.id, name: valid.name }],
    });
  });
});

describe('effectiveInstanceId & SessionLoadouts compatibility filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      auth: makeAuthResponse({ id: 'user-1' }),
      profile: makeProfile({ id: 'user-1' }),
    });
  });

  it('effectiveInstanceId matches across server-tick and backend snapshot shapes', () => {
    const serverTickSnap = makeLoadoutSnapshot({
      id: 'snap-tick',
      name: 'Server Tick Loadout',
      kineticInstanceId: '6917529999999999999',
      kineticTopInstanceId: '111111',
      kineticUseItemProperties: true,
    });

    const backendSnap = makeLoadoutSnapshot({
      id: 'snap-backend',
      name: 'Backend Loadout',
      kineticInstanceId: '6917529999999999999',
      kineticTopInstanceId: '6917529999999999999',
    });

    expect(effectiveInstanceId(serverTickSnap.loadout[KINETIC_BUCKET])).toBe(
      '6917529999999999999',
    );
    expect(effectiveInstanceId(backendSnap.loadout[KINETIC_BUCKET])).toBe(
      '6917529999999999999',
    );
    expect(areSnapshotsCompatible(serverTickSnap, backendSnap)).toBe(true);
  });

  it.each([
    { isOwner: true, userId: 'other-user', characterId: 'char-1' },
    { isOwner: true, userId: 'user-1', characterId: 'other-character' },
    { isOwner: false, userId: 'user-1', characterId: 'char-1' },
  ])('hides Compare for an ineligible session (%j)', (testCase) => {
    const { isOwner, userId, characterId } = testCase;
    const base = makeLoadoutSnapshot({ id: 'base', name: 'Base Loadout' });
    mockUseProfileData.mockReturnValue({
      isOwner,
      auth: isOwner ? makeAuthResponse({ id: 'user-1' }) : undefined,
      profile: makeProfile({ id: 'user-1' }),
    });
    mockUseSessionData.mockReturnValue({
      session: makeSession({ userId, characterId }),
      loadouts: { base: toLoadout(base) },
    });

    const characterPath = '/profile/user-1/c/char-1';
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <LoadoutCompareStore characterPath={characterPath}>
            <CharacterComparison characterPath={characterPath} />
          </LoadoutCompareStore>
        ),
        children: [
          {
            index: true,
            element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
          },
        ],
      },
    ]);
    render(<RouterProvider router={router} />);

    expect(screen.getByRole('link', { name: 'Base Loadout' })).toBeVisible();
    expect(screen.queryByRole('button', { name: '+ Compare' })).toBeNull();
  });

  it.each([
    { saved: 'merged,primary,other', available: 'primary,other' },
    { saved: 'merged', available: '' },
    { saved: 'missing,primary,other', available: 'primary,other' },
    { saved: 'foreign,primary,other', available: 'primary,other' },
  ])(
    'restores only comparable builds from a saved session link ($saved)',
    async ({ saved, available }) => {
      vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', 'true');
      vi.mocked(getAuth).mockResolvedValueOnce(
        makeAuthResponse({ id: 'user-1' }),
      );

      const primary = makeLoadoutSnapshot({
        id: 'primary',
        name: 'Kept Build',
      });
      const merged = makeLoadoutSnapshot({
        id: 'merged',
        name: 'Merged Build',
      });
      const other = makeSnapshot({
        id: 'other',
        name: 'Build From Another Session',
      });
      const foreign = makeSnapshot({
        id: 'foreign',
        name: 'Build From Another Character',
        characterId: 'other-character',
      });
      const snapshots = new Map([
        [primary.id, primary],
        [merged.id, { ...merged, mergedIntoId: primary.id }],
        [other.id, other],
        [foreign.id, foreign],
      ]);
      vi.mocked(getSnapshot).mockImplementation(
        async ({ path: { snapshotId } }) => {
          const snapshot = snapshots.get(snapshotId);
          return snapshot
            ? apiOk(snapshot)
            : apiError(
                makeOneTrickError({ message: 'Snapshot not found' }),
                404,
              );
        },
      );
      mockUseSessionData.mockReturnValue({
        session: makeSession(),
        loadouts: { primary: toLoadout(primary), merged: toLoadout(merged) },
      });

      const characterPath = '/profile/user-1/c/char-1';
      const sessionPath = `${characterPath}/sessions/sess-1/loadouts`;
      const router = createMemoryRouter(
        [
          {
            path: sessionPath,
            HydrateFallback: () => null,
            element: (
              <LoadoutCompareStore characterPath={characterPath}>
                <CharacterComparison characterPath={characterPath} />
              </LoadoutCompareStore>
            ),
            children: [
              {
                id: 'session-loadout',
                index: true,
                loader: ({ request }) =>
                  loader(makeLoaderArgs({ request, params: DEFAULT_PARAMS })),
                element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
              },
            ],
          },
        ],
        { initialEntries: [`${sessionPath}?compare=${saved}`] },
      );
      render(<RouterProvider router={router} />);

      expect(
        await screen.findByRole('link', { name: 'Merged Build' }),
      ).toBeVisible();
      if (!available) {
        expect(
          screen.queryByRole('region', { name: 'Compare dock' }),
        ).toBeNull();
        return;
      }

      const dock = screen.getByRole('region', { name: 'Compare dock' });
      expect(within(dock).getByText('Kept Build')).toBeVisible();
      expect(
        within(dock).getByText('Build From Another Session'),
      ).toBeInTheDocument();
      expect(within(dock).queryByText('Merged Build')).toBeNull();
      const compare = within(dock).getByRole('link', { name: 'Compare (2/3)' });
      expect(
        new URL(
          compare.getAttribute('href')!,
          'https://example.com',
        ).searchParams.get('compare'),
      ).toBe(available);
    },
  );

  it('excludes loadouts with different Subclass or weapons and disables Merge button when none are compatible', () => {
    const baseSnap = makeLoadoutSnapshot({
      id: 'snap-1',
      name: 'Solar Rose Loadout',
    });
    const compatibleSnap = makeLoadoutSnapshot({
      id: 'snap-2',
      name: 'Solar Rose Variant',
    });
    const differentSubclassSnap = makeLoadoutSnapshot({
      id: 'snap-3',
      name: 'Void Rose Loadout',
      subclassName: 'Void Hunter',
      subclassHash: 999999999n,
    });

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-1': toLoadout(baseSnap),
        'snap-2': toLoadout(compatibleSnap),
        'snap-3': toLoadout(differentSubclassSnap),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getAllByText('Solar Hunter')).toHaveLength(2);
    expect(screen.getByText('Void Hunter')).toBeInTheDocument();
    expect(screen.getAllByText('Rose')).toHaveLength(3);
    expect(screen.getAllByText('Matador 64')).toHaveLength(3);

    const mergeButtons = screen.getAllByRole('button', {
      name: /merge into this loadout/i,
    });
    expect(mergeButtons[0]).not.toBeDisabled();
    expect(mergeButtons[1]).not.toBeDisabled();
    expect(mergeButtons[2]).toBeDisabled();
  });

  it('keeps MergeLoadoutDialog open and renders error message when merge action returns { ok: false, error }', async () => {
    const user = userEvent.setup();
    const baseSnap = makeLoadoutSnapshot({
      id: 'snap-1',
      name: 'Primary Session Loadout',
    });
    const compatibleSnap = makeLoadoutSnapshot({
      id: 'snap-2',
      name: 'Duplicate Session Loadout',
    });
    const incompatibleWeaponSnap = makeLoadoutSnapshot({
      id: 'snap-3',
      name: 'Different Weapon Loadout',
      kineticInstanceId: '6917529888888888888',
    });

    const onOpenChange = vi.fn();

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={onOpenChange}
            baseSnapshot={baseSnap}
            availableSnapshots={[
              baseSnap,
              compatibleSnap,
              incompatibleWeaponSnap,
            ]}
          />
        ),
      },
      {
        path: '/action/merge-loadout',
        action: async () => ({
          ok: false,
          error: 'Failed to merge: incompatible subclass',
        }),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        'Primary Session Loadout',
      ),
    ).toBeInTheDocument();

    await selectCompatibleOption(user, /Duplicate Session Loadout/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to merge: incompatible subclass',
      );
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('shows preview diffs through a swapped merge and can reopen after success', async () => {
    const user = userEvent.setup();
    const snapA = makeLoadoutSnapshot({
      id: 'snap-a',
      name: 'Session Loadout A',
    });
    const snapB = makeLoadoutSnapshot({
      id: 'snap-b',
      name: 'Session Loadout B',
    });
    const snapC = makeLoadoutSnapshot({
      id: 'snap-c',
      name: 'Session Loadout C',
    });

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-a': toLoadout(snapA),
        'snap-b': toLoadout(snapB),
        'snap-c': toLoadout(snapC),
      },
    });

    const submittedPayloads: {
      baseLoadoutId: FormDataEntryValue | null;
      sourceSnapshotIds: FormDataEntryValue | null;
    }[] = [];

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
      },
      {
        path: '/action/merge-loadout',
        loader: ({ request }) => {
          const baseId = new URL(request.url).searchParams.get(
            'baseSnapshotId',
          );
          expect(new URL(request.url).searchParams.get('sessionId')).toBe(
            'sess-1',
          );
          const candidates = [snapA, snapB, snapC];
          return {
            baseSnapshot: candidates.find((snapshot) => snapshot.id === baseId),
            availableSnapshots: candidates.filter(
              (snapshot) => snapshot.id !== baseId,
            ),
            gearComparisons: new Map([
              [snapC.id, makeSimilarityGearComparison()],
            ]),
          };
        },
        action: async ({ request }) => {
          const formData = await request.formData();
          submittedPayloads.push({
            baseLoadoutId: formData.get('baseLoadoutId'),
            sourceSnapshotIds: formData.get('sourceSnapshotIds'),
          });
          return { ok: true };
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    const mergeButtons = screen.getAllByRole('button', {
      name: /merge into this loadout/i,
    });
    await user.click(mergeButtons[0]);

    expect(
      within(await screen.findByTestId('merge-step1-keep-section')).getByText(
        'Session Loadout A',
      ),
    ).toBeInTheDocument();

    const reviewBtn = screen.getByRole('button', { name: /review merge/i });
    expect(reviewBtn).toBeDisabled();

    await selectCompatibleOption(user, /Session Loadout C/i);
    const expectGearDiffs = (kineticTraits: RegExp) => {
      const diffTable = screen.getByTestId('merge-differences-summary');
      expect(diffTable).toHaveTextContent(kineticTraits);
      for (const text of [
        'Opening Shot',
        'Killing Wind',
        'Iron Resolve',
        'Iron Pledge (1pc)',
        'Blade Barrage',
        'On Your Mark',
        'FragmentsKeepUnavailableRemoveUnavailable',
      ]) {
        expect(diffTable).toHaveTextContent(text);
      }
    };
    expectGearDiffs(/Kinetic Traits.*Slideshot.*Perpetual Motion/);
    await user.click(screen.getByRole('button', { name: /swap direction/i }));
    expectGearDiffs(/Kinetic Traits.*Perpetual Motion.*Slideshot/);
    await user.click(reviewBtn);
    expectGearDiffs(/Kinetic Traits.*Perpetual Motion.*Slideshot/);
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(
        screen.queryByText('Review & Confirm Merge'),
      ).not.toBeInTheDocument();
    });

    expect(submittedPayloads).toEqual([
      {
        baseLoadoutId: 'snap-c',
        sourceSnapshotIds: 'snap-a',
      },
    ]);

    await user.click(
      screen.getAllByRole('button', { name: /merge into this loadout/i })[1],
    );

    expect(await screen.findByText('Step 1 of 2')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        'Session Loadout B',
      ),
    ).toBeInTheDocument();
  });

  it.each(['disabled', 'dock only', 'URL selection'])(
    'merges with an empty preview map and updates the comparison selection (%s)',
    async (mode) => {
      const enabled = mode !== 'disabled';
      const hasCompareQuery = mode === 'URL selection';
      vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', String(enabled));
      const user = userEvent.setup();
      const base = makeLoadoutSnapshot({ id: 'base', name: 'Base Loadout' });
      const candidate = makeLoadoutSnapshot({
        id: 'candidate',
        name: 'Candidate Loadout',
      });
      const auth = makeAuthResponse({ id: 'user-1' });
      vi.mocked(getAuth).mockResolvedValue(auth);
      const unrelated = makeSnapshot({ id: 'unrelated', name: 'Other Build' });
      const snapshots = new Map([
        [base.id, base],
        [candidate.id, candidate],
        [unrelated.id, unrelated],
      ]);
      vi.mocked(getSnapshot).mockImplementation(
        async ({ path: { snapshotId } }) => {
          const snapshot = snapshots.get(snapshotId);
          return snapshot
            ? apiOk(snapshot)
            : apiError(
                makeOneTrickError({ message: 'Snapshot not found' }),
                404,
              );
        },
      );
      vi.mocked(mergeSnapshots).mockImplementationOnce(async () => {
        snapshots.set(candidate.id, { ...candidate, mergedIntoId: base.id });
        return apiOk(true);
      });
      mockUseSessionData.mockReturnValue({
        session: makeSession(),
        loadouts: {
          base: toLoadout(base),
          candidate: toLoadout(candidate),
        },
      });

      const characterPath = '/profile/user-1/c/char-1';
      const sessionPath = `${characterPath}/sessions/sess-1/loadouts`;
      const routes: RouteObject[] = [
        {
          path: `${characterPath}/sessions/sess-1`,
          HydrateFallback: () => null,
          element: enabled ? (
            <LoadoutCompareStore characterPath={characterPath}>
              <CharacterComparison characterPath={characterPath} />
            </LoadoutCompareStore>
          ) : undefined,
          children: [
            {
              path: 'loadouts',
              id: 'session-loadout',
              loader: ({ request }) =>
                loader(makeLoaderArgs({ request, params: DEFAULT_PARAMS })),
              element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
            },
          ],
        },
        {
          path: '/action/merge-loadout',
          loader: () => ({
            baseSnapshot: base,
            availableSnapshots: [candidate],
            gearComparisons: new Map(),
          }),
          action: ({ request }) =>
            mergeLoadoutAction(makeActionArgs({ request })),
        },
      ];
      const router = createMemoryRouter(routes, {
        initialEntries: [
          hasCompareQuery
            ? `${sessionPath}?compare=base,candidate,unrelated&mode=competitive#builds`
            : sessionPath,
        ],
      });

      const { unmount } = render(<RouterProvider router={router} />);

      const dock = () => screen.getByRole('region', { name: 'Compare dock' });
      if (hasCompareQuery) {
        expect(
          await screen.findByRole('link', { name: 'Compare (3/3)' }),
        ).toBeVisible();
      } else if (enabled) {
        const buttons = await screen.findAllByRole('button', {
          name: '+ Compare',
        });
        await user.click(buttons[0]);
        await screen.findByRole('button', { name: 'In Compare' });
        await user.click(buttons[1]);
        expect(
          await screen.findByRole('link', { name: 'Compare (2/3)' }),
        ).toBeVisible();
      } else {
        await screen.findByRole('link', { name: 'Base Loadout' });
        expect(screen.queryByRole('button', { name: '+ Compare' })).toBeNull();
        expect(getSnapshot).not.toHaveBeenCalled();
      }

      await user.click(
        screen.getAllByRole('button', { name: /merge into this loadout/i })[0],
      );
      await screen.findByText('Step 1 of 2');
      await selectCompatibleOption(user, /Candidate Loadout/i);
      expect(screen.getByTestId('merge-differences-summary')).toHaveTextContent(
        'Kinetic TraitsKeepUnavailableRemoveUnavailable',
      );

      await user.click(screen.getByRole('button', { name: /review merge/i }));
      expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
      expect(screen.getByTestId('merge-differences-summary')).toHaveTextContent(
        'Kinetic TraitsKeepUnavailableRemoveUnavailable',
      );
      await user.click(screen.getByRole('button', { name: /confirm merge/i }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      if (hasCompareQuery) {
        await waitFor(() => {
          expect(router.state.location.search).toBe(
            '?compare=base%2Cunrelated&mode=competitive',
          );
        });
        const { pathname, search, hash } = router.state.location;
        expect(hash).toBe('#builds');
        expect(router.state.historyAction).toBe('REPLACE');

        unmount();
        render(
          <RouterProvider
            router={createMemoryRouter(routes, {
              initialEntries: [`${pathname}${search}${hash}`],
            })}
          />,
        );
        const compare = await screen.findByRole('link', {
          name: 'Compare (2/3)',
        });
        const compareUrl = new URL(
          compare.getAttribute('href')!,
          'https://example.com',
        );
        expect(compareUrl.searchParams.get('compare')).toBe('base,unrelated');
      } else if (enabled) {
        expect(within(dock()).getByText(base.name!)).toBeVisible();
        expect(within(dock()).queryByText(candidate.name!)).toBeNull();
        expect(
          screen.getByRole('link', { name: 'Candidate Loadout' }),
        ).toBeVisible();
        expect(router.state.location.search).toBe('');

        vi.mocked(getSnapshot).mockClear();
        const addCandidate = screen.getByRole('button', { name: '+ Compare' });
        await user.click(addCandidate);
        await waitFor(() => {
          expect(getSnapshot).toHaveBeenCalledWith({
            path: { snapshotId: candidate.id },
            signal: expect.any(AbortSignal),
          });
          expect(addCandidate).toBeEnabled();
        });
        expect(within(dock()).queryByText(candidate.name!)).toBeNull();
        expect(
          within(dock()).queryByRole('link', { name: 'Compare (2/3)' }),
        ).toBeNull();
      }
      expect(mergeSnapshots).toHaveBeenCalledExactlyOnceWith({
        path: { snapshotId: base.id },
        body: { sourceSnapshotIds: [candidate.id] },
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'X-User-ID': auth.id,
        },
      });
    },
  );

  it('waits for a fresh preview when reopening the same loadout', async () => {
    const user = userEvent.setup();
    const base = makeLoadoutSnapshot({ id: 'base', name: 'Base Loadout' });
    const original = makeLoadoutSnapshot({
      id: 'original',
      name: 'Original Candidate',
    });
    const updated = makeLoadoutSnapshot({
      id: 'updated',
      name: 'Updated Candidate',
    });
    const updatedPreview = {
      baseSnapshot: base,
      availableSnapshots: [updated],
    };
    let resolveRefresh!: (preview: typeof updatedPreview) => void;
    const refresh = new Promise<typeof updatedPreview>((resolve) => {
      resolveRefresh = resolve;
    });
    const loader = vi
      .fn()
      .mockResolvedValueOnce({
        baseSnapshot: base,
        availableSnapshots: [original],
      })
      .mockReturnValueOnce(refresh);

    mockUseSessionData.mockReturnValue({
      loadouts: {
        base: toLoadout(base),
        original: toLoadout(original),
        updated: toLoadout(updated),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
      },
      { path: '/action/merge-loadout', loader },
    ]);

    render(<RouterProvider router={router} />);
    const mergeButton = screen.getAllByRole('button', {
      name: 'Merge Into This Loadout',
    })[0];

    await user.click(mergeButton);
    await screen.findByRole('dialog');
    await selectCompatibleOption(user, /Original Candidate/i);
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    await user.click(mergeButton);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('button', { name: 'Loading Loadouts…' }),
    ).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    resolveRefresh(updatedPreview);
    await screen.findByRole('dialog');
    await selectCompatibleOption(user, /Updated Candidate/i);
    expect(screen.getByRole('combobox')).toHaveTextContent('Updated Candidate');
  });

  it('excludes hydrated fireteam companion snapshots belonging to other characters', () => {
    const ownerSnap = makeLoadoutSnapshot({
      id: 'snap-owner',
      name: 'Owner Loadout',
    });
    const companionSnap: CharacterSnapshot = {
      ...makeLoadoutSnapshot({
        id: 'snap-companion',
        name: 'Companion Titan Loadout',
        kineticName: 'Ace of Spades',
        energyName: 'Found Verdict',
        subclassName: 'Arc Titan',
      }),
      userId: 'user-tragic',
      characterId: 'char-tragic',
    };

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-owner': toLoadout(ownerSnap),
        'snap-companion': toLoadout(companionSnap),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SessionLoadouts {...makeSessionLoadoutsProps()} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    const ownerHeading = screen.getByRole('heading', { name: 'Owner Loadout' });
    expect(ownerHeading).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Owner Loadout' })).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts/snap-owner',
    );
    expect(screen.getByText('Solar Hunter')).toBeInTheDocument();
    expect(screen.getByText('Rose')).toBeInTheDocument();
    expect(screen.getByText('Matador 64')).toBeInTheDocument();
    expect(screen.getByText('Mobility').parentElement).toHaveTextContent('100');
    expect(
      screen.queryByRole('heading', { name: 'Companion Titan Loadout' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Arc Titan')).not.toBeInTheDocument();
    expect(screen.queryByText('Ace of Spades')).not.toBeInTheDocument();
  });
});
