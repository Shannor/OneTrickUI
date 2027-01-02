import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  type ActionFunctionArgs,
  Outlet,
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as mergeLoadoutAction } from '~/actions/merge-loadout';
import {
  type ArmorSetBonus,
  type CharacterSnapshot,
  type GetSimilarSnapshotsResponse,
  type OneTrickError,
  type PlayerStats,
  type SimilarSnapshotItem,
  type Socket,
  mergeSnapshots,
} from '~/api';
import { LoadoutCompareStore } from '~/components/loadout-compare-store';
import { LoadoutCompareToggle } from '~/components/loadout-compare-toggle';
import {
  CHEST_BUCKET,
  ENERGY_BUCKET,
  HELMET_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';
import { CharacterComparison } from '~/layouts/character-layout';
import { shouldRevalidate } from '~/routes/loadout-similar';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeClassStat,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';
import { makeActionArgs } from '~/test/router-helpers';

import { SimilarLoadoutsView } from './similar-loadouts-view';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    mergeSnapshots: vi.fn(),
  };
});

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

afterEach(() => vi.unstubAllEnvs());

const mockAuth = makeAuthResponse({
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  timestamp: new Date('2026-12-01T00:00:00Z'),
});

function makeMergeActionRoute(onFormData?: (formData: FormData) => void) {
  return {
    path: '/action/merge-loadout',
    action: async (args: ActionFunctionArgs) => {
      if (onFormData) {
        onFormData(await args.request.clone().formData());
      }
      return mergeLoadoutAction(
        makeActionArgs({
          request: args.request,
          pattern: '/action/merge-loadout',
        }),
      );
    },
  };
}

function buildTestSnapshot({
  id,
  name,
  exoticHelmetName = 'Wormhusk Crown',
  exoticHelmetHash = 1001n,
  legendaryChestName = 'Disaster Corps Vest',
  powerName = 'Boomslang-4fr',
  powerHash = 3001n,
  healthStat = 170,
  superStat = 80,
  armorSetBonuses,
  subclassSockets,
}: {
  id: string;
  name: string;
  exoticHelmetName?: string;
  exoticHelmetHash?: bigint;
  legendaryChestName?: string;
  powerName?: string;
  powerHash?: bigint;
  healthStat?: number;
  superStat?: number;
  armorSetBonuses?: ArmorSetBonus[];
  subclassSockets?: Socket[];
}): CharacterSnapshot {
  return makeSnapshot({
    id,
    name,
    hash: `hash-${id}`,
    armorSetBonuses,
    stats: {
      '392767087': makeClassStat({
        name: 'Health',
        value: healthStat,
      }),
      '144602215': makeClassStat({
        name: 'Super',
        value: superStat,
      }),
      '1935470627': makeClassStat({
        name: 'Power',
        value: 548,
      }),
    },
    loadout: {
      [SUBCLASS_BUCKET]: makeItemSnapshot({
        itemHash: 3284755031n,
        instanceId: '3284755031',
        bucketHash: BigInt(SUBCLASS_BUCKET),
        name: 'Threadrunner',
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: 'Threadrunner',
            itemHash: 3284755031n,
            instanceId: '3284755031',
            bucketHash: BigInt(SUBCLASS_BUCKET),
            tierType: 2,
            tierTypeName: 'Basic',
          }),
          sockets: subclassSockets,
        }),
      }),
      [KINETIC_BUCKET]: makeItemSnapshot({
        itemHash: 1498876634n,
        instanceId: '6917529000000000001',
        bucketHash: BigInt(KINETIC_BUCKET),
        name: 'Rose',
      }),
      [ENERGY_BUCKET]: makeItemSnapshot({
        itemHash: 2465295065n,
        instanceId: '6917529000000000002',
        bucketHash: BigInt(ENERGY_BUCKET),
        name: 'Matador 64',
      }),
      [POWER_BUCKET]: makeItemSnapshot({
        itemHash: powerHash,
        instanceId: String(powerHash),
        bucketHash: BigInt(POWER_BUCKET),
        name: powerName,
      }),
      [HELMET_BUCKET]: makeItemSnapshot({
        itemHash: exoticHelmetHash,
        instanceId: String(exoticHelmetHash),
        bucketHash: BigInt(HELMET_BUCKET),
        name: exoticHelmetName,
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: exoticHelmetName,
            itemHash: exoticHelmetHash,
            instanceId: String(exoticHelmetHash),
            bucketHash: BigInt(HELMET_BUCKET),
            tierType: 6,
            tierTypeName: 'Exotic',
          }),
        }),
      }),
      [CHEST_BUCKET]: makeItemSnapshot({
        itemHash: 5001n,
        instanceId: '6917529000000000099',
        bucketHash: BigInt(CHEST_BUCKET),
        name: legendaryChestName,
      }),
    },
  });
}

describe('SimilarLoadoutsView', () => {
  const targetSnapshot = buildTestSnapshot({
    id: 'target-1',
    name: 'Defensive Dominant',
    exoticHelmetName: 'Wormhusk Crown',
    exoticHelmetHash: 1001n,
    legendaryChestName: 'Target Legendary Chest',
    powerName: 'Boomslang-4fr',
    powerHash: 3001n,
    healthStat: 170,
    superStat: 80,
  });

  const highCandidateSnapshot = buildTestSnapshot({
    id: 'cand-high',
    name: "Primed' Roaming Gamer Mode",
    exoticHelmetName: 'Wormhusk Crown',
    exoticHelmetHash: 1001n,
    legendaryChestName: 'Noisy Legendary Chest Piece A',
    powerName: 'Hammerhead',
    powerHash: 3002n,
    healthStat: 160,
    superStat: 90,
  });

  const baseCandidateSnapshot = buildTestSnapshot({
    id: 'cand-base',
    name: 'Passive Rapid',
    exoticHelmetName: 'St0mp-EE5',
    exoticHelmetHash: 1002n,
    legendaryChestName: 'Noisy Legendary Chest Piece B',
    powerName: 'Hammerhead',
    powerHash: 3002n,
    healthStat: 169,
    superStat: 85,
  });

  const mockItems: SimilarSnapshotItem[] = [
    makeSimilarSnapshot({
      snapshot: highCandidateSnapshot,
      tier: 'high',
      exoticArmorMatch: true,
      powerWeaponMatch: false,
      armorSetBonusMatch: true,
      statDiffs: { Health: -10, Super: 10 },
    }),
    makeSimilarSnapshot({
      snapshot: baseCandidateSnapshot,
      tier: 'base',
      exoticArmorMatch: false,
      powerWeaponMatch: false,
      armorSetBonusMatch: true,
      statDiffs: { Health: -1, Super: 5 },
    }),
  ];

  const mockStats: Record<string, PlayerStats> = {
    'target-1': {
      kills: { value: 200 },
      deaths: { value: 100 },
      kd: { value: 2.0 },
      standing: { value: 0.75 },
    },
    'cand-high': {
      kills: { value: 100 },
      deaths: { value: 100 },
      kd: { value: 1.0 },
      standing: { value: 0.5 },
    },
    'cand-base': {
      kills: { value: 60 },
      deaths: { value: 100 },
      kd: { value: 0.6 },
      standing: { value: 0.2 },
    },
  };

  const mockCounts: Record<string, number> = {
    'target-1': 20,
    'cand-high': 10,
    'cand-base': 10,
  };

  const mockInitialData: GetSimilarSnapshotsResponse = {
    target: targetSnapshot,
    items: mockItems,
    stats: mockStats,
    count: mockCounts,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('groups High Similarity and Base Similarity candidates accurately, toggles Select/Deselect All High label, and excludes Legendary armor buckets', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={mockInitialData} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByTestId('high-similarity-group')).toBeInTheDocument();
    expect(screen.getByTestId('base-similarity-group')).toBeInTheDocument();
    expect(screen.getByText('High Similarity (1)')).toBeInTheDocument();
    expect(screen.getByText('Base Similarity (1)')).toBeInTheDocument();

    expect(screen.getByText('Exotic Armor Match')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Exotic: St0mp-EE5/i }),
    ).toHaveAttribute('data-diff-kind', 'exotic');
    const powerDiffButtons = screen.getAllByRole('button', {
      name: /Power: Hammerhead/i,
    });
    expect(powerDiffButtons).toHaveLength(2);
    expect(powerDiffButtons[0]).toHaveAttribute('data-diff-kind', 'power');
    expect(powerDiffButtons[0]).toHaveAttribute('data-rarity', 'legendary');
    expect(screen.getByRole('button', { name: 'Health -10' })).toHaveAttribute(
      'data-delta-sign',
      'negative',
    );
    expect(screen.getByRole('button', { name: 'Super +10' })).toHaveAttribute(
      'data-delta-sign',
      'positive',
    );

    const selectAllBtn = screen.getByRole('button', {
      name: 'Select All High Similarity',
    });
    await user.click(selectAllBtn);
    expect(
      screen.getByRole('button', { name: 'Deselect All High Similarity' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Deselect All High Similarity' }),
    );
    expect(
      screen.getByRole('button', { name: 'Select All High Similarity' }),
    ).toBeInTheDocument();

    expect(
      screen.queryByText('Target Legendary Chest'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Noisy Legendary Chest Piece A'),
    ).not.toBeInTheDocument();
  });

  it('compares equipped subclass aspects and fragments in both similarity groups', async () => {
    const aspect = makeSocket({
      name: 'Widow’s Silk',
      plugHash: 100,
      description: '',
      isEnabled: true,
      isVisible: true,
      itemTypeDisplayName: 'Strand Aspect',
    });
    const fragment: Socket = {
      ...aspect,
      name: 'Thread of Generation',
      plugHash: 200,
      itemTypeDisplayName: 'Strand Fragment',
    };
    const sharedFragment = {
      ...fragment,
      name: 'Thread of Warding',
      plugHash: 201,
    };
    const replacementAspect = {
      ...aspect,
      name: 'Ensnaring Slam',
      plugHash: 101,
    };
    const replacementFragment = {
      ...fragment,
      name: 'Thread of Ascent',
      plugHash: 202,
    };
    const targetSockets = [aspect, fragment, sharedFragment];
    const initialData: GetSimilarSnapshotsResponse = {
      ...mockInitialData,
      target: buildTestSnapshot({
        id: 'target-sockets',
        name: 'Primary',
        subclassSockets: targetSockets,
      }),
      items: [
        {
          ...mockItems[0],
          snapshot: buildTestSnapshot({
            id: 'cand-match',
            name: 'Matching Subclass',
            subclassSockets: [
              sharedFragment,
              fragment,
              aspect,
              { ...replacementAspect, isEnabled: false },
              { ...replacementFragment, isVisible: false },
              { ...fragment, name: 'Empty Fragment Socket', plugHash: 203 },
            ],
          }),
        },
        {
          ...mockItems[0],
          snapshot: buildTestSnapshot({
            id: 'cand-subclass-diff',
            name: 'Different Subclass Choices',
            subclassSockets: [
              replacementAspect,
              sharedFragment,
              replacementFragment,
            ],
          }),
        },
        {
          ...mockItems[1],
          snapshot: buildTestSnapshot({
            id: 'cand-fragment-removed',
            name: 'Fewer Fragments',
            subclassSockets: [aspect, sharedFragment],
          }),
        },
        mockItems[1],
      ],
    };
    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={initialData} />,
      },
    ]);
    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    expect(
      screen.getByTestId('similar-candidate-cand-match'),
    ).toHaveTextContent('Aspects & Fragments Match');
    expect(screen.getByTestId('similar-candidate-cand-base')).toHaveTextContent(
      'Subclass Details Unavailable',
    );

    const changes = screen.getByRole('button', {
      name: 'Aspects & Fragments Differ',
    });
    await user.click(changes);

    const comparison = await screen.findByRole('tooltip');
    const primary = within(comparison).getByRole('region', {
      name: 'Primary Target',
    });
    const current = within(comparison).getByRole('region', {
      name: 'This Loadout',
    });

    expect(primary).toHaveTextContent('AspectsWidow’s Silk');
    expect(primary).toHaveTextContent('FragmentsThread of Generation');
    expect(current).toHaveTextContent('AspectsEnsnaring Slam');
    expect(current).toHaveTextContent('FragmentsThread of Ascent');
    expect(comparison).not.toHaveTextContent('Thread of Warding');

    await user.click(changes);
    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Fragments Differ' }));

    const removal = await screen.findByRole('tooltip');
    expect(
      within(removal).getByRole('region', { name: 'Primary Target' }),
    ).toHaveTextContent('FragmentsThread of Generation');
    expect(
      within(removal).getByRole('region', { name: 'This Loadout' }),
    ).toHaveTextContent('FragmentsNone');
  });

  it('checking/unchecking multiple candidates updates the Live Combined Stats Preview', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={mockInitialData} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    const primaryHeader = screen.getByTestId('primary-loadout-header');
    expect(primaryHeader).toHaveTextContent('Threadrunner');

    const gearButtons = screen
      .getByTestId('primary-gear-grid')
      .querySelectorAll('button');
    expect(Array.from(gearButtons).map((btn) => btn.textContent)).toEqual([
      expect.stringContaining('KineticRose'),
      expect.stringContaining('EnergyMatador 64'),
      expect.stringContaining('Power WeaponBoomslang-4fr'),
      expect.stringContaining('Exotic ArmorWormhusk Crown'),
    ]);

    const combinedSection = screen.getByTestId('combined-stats-preview');
    expect(combinedSection).toHaveTextContent('Combined');
    expect(combinedSection).not.toHaveTextContent('Combined Matches');
    expect(combinedSection).not.toHaveTextContent('Combined Win Rate');
    expect(combinedSection).not.toHaveTextContent('Combined K/D');

    expect(screen.getByTestId('combined-matches-value')).toHaveTextContent(
      '20',
    );
    expect(screen.getByTestId('combined-winrate-value')).toHaveTextContent(
      '75%',
    );
    expect(screen.getByTestId('combined-kd-value')).toHaveTextContent('2.00');

    const highCheckbox = screen.getByRole('checkbox', {
      name: /select primed' roaming gamer mode/i,
    });
    const highCandidate = screen.getByTestId('similar-candidate-cand-high');
    await user.click(within(highCandidate).getByText('50% Win Rate'));
    expect(highCheckbox).toBeChecked();

    expect(screen.getByTestId('combined-matches-value')).toHaveTextContent(
      '30',
    );
    expect(screen.getByTestId('combined-winrate-value')).toHaveTextContent(
      '67%',
    );
    expect(screen.getByTestId('combined-kd-value')).toHaveTextContent('1.50');

    const baseCheckbox = screen.getByRole('checkbox', {
      name: /select passive rapid/i,
    });
    await user.click(baseCheckbox);

    expect(screen.getByTestId('combined-matches-value')).toHaveTextContent(
      '40',
    );
    expect(screen.getByTestId('combined-winrate-value')).toHaveTextContent(
      '55%',
    );
    expect(screen.getByTestId('combined-kd-value')).toHaveTextContent('1.20');
  });

  it('renders a "View Loadout" link on each candidate pointing to that candidate loadout page', () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={mockInitialData}
            userId="user-1"
            characterId="char-1"
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.queryByRole('button', { name: /swap primary/i }),
    ).not.toBeInTheDocument();

    const viewLinks = screen.getAllByRole('link', { name: /view loadout/i });
    expect(viewLinks).toHaveLength(2);
    expect(viewLinks[0]).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts/cand-high',
    );
    expect(viewLinks[1]).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts/cand-base',
    );
  });

  it('keeps compare independent from merge selection and preserves remaining builds on refresh after a partial merge', async () => {
    vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', 'true');
    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(mergeSnapshots)
      .mockResolvedValueOnce(
        apiError(makeOneTrickError({ message: 'Merge failed' }), 500),
      )
      .mockResolvedValueOnce(apiOk(true));
    const characterPath = '/profile/user-1/c/char-1';
    const similarPath = `${characterPath}/loadouts/target-1/similar`;
    const initialData = {
      ...mockInitialData,
      items: [
        ...mockInitialData.items,
        makeSimilarSnapshot({
          snapshot: {
            ...highCandidateSnapshot,
            id: 'wrong-user',
            userId: 'user-2',
          },
        }),
        makeSimilarSnapshot({
          snapshot: {
            ...highCandidateSnapshot,
            id: 'wrong-character',
            characterId: 'char-2',
          },
        }),
      ],
    };
    const createRouter = (entry: string, data: GetSimilarSnapshotsResponse) => {
      const loader = vi.fn(() => ({ ...data }));

      function SimilarRoute() {
        const initialData = useLoaderData<typeof loader>();
        return (
          <>
            <LoadoutCompareToggle snapshot={initialData.target} />
            <LoadoutCompareToggle
              snapshot={makeSnapshot({ id: 'other', name: 'Other build' })}
            />
            <SimilarLoadoutsView
              initialData={initialData}
              userId="user-1"
              characterId="char-1"
            />
          </>
        );
      }

      const router = createMemoryRouter(
        [
          {
            element: (
              <LoadoutCompareStore characterPath={characterPath}>
                <Outlet />
              </LoadoutCompareStore>
            ),
            children: [
              {
                element: <CharacterComparison characterPath={characterPath} />,
                children: [
                  {
                    path: similarPath,
                    loader,
                    shouldRevalidate,
                    Component: SimilarRoute,
                    HydrateFallback: () => null,
                  },
                ],
              },
              makeMergeActionRoute(),
            ],
          },
        ],
        { initialEntries: [entry] },
      );
      return { router, loader };
    };
    const { router, loader } = createRouter(
      `${similarPath}?compare=cand-base&mode=trials#similar`,
      initialData,
    );
    const user = userEvent.setup();
    const { unmount } = render(<RouterProvider router={router} />);

    const high = within(
      await screen.findByTestId('similar-candidate-cand-high'),
    );
    const base = within(screen.getByTestId('similar-candidate-cand-base'));
    for (const id of ['wrong-user', 'wrong-character']) {
      const candidate = within(screen.getByTestId(`similar-candidate-${id}`));
      expect(candidate.getByRole('checkbox')).toBeVisible();
      expect(candidate.queryByRole('button', { name: /compare/i })).toBeNull();
    }
    const checkbox = high.getByRole('checkbox');
    await user.click(high.getByRole('button', { name: '+ Compare' }));
    expect(checkbox).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Merge Selected (0)' }),
    ).toBeDisabled();
    await user.click(checkbox);
    await user.click(screen.getAllByRole('button', { name: '+ Compare' })[0]);
    expect(checkbox).toBeChecked();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Compare full' })).toBeDisabled();
    expect(
      high.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toBeEnabled();

    const merge = screen.getByRole('button', { name: 'Merge Selected (1)' });
    await user.click(merge);
    expect(await screen.findByRole('alert')).toHaveTextContent('Merge failed');
    expect(
      high.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toBeVisible();
    expect(
      new URLSearchParams(router.state.location.search).get('compare'),
    ).toBe('cand-base,cand-high,target-1');
    expect(loader).toHaveBeenCalledTimes(1);

    await user.click(merge);
    await waitFor(() =>
      expect(
        high.getByRole('button', { name: '+ Compare', pressed: false }),
      ).toBeVisible(),
    );
    expect(
      base.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toBeVisible();
    const dock = within(screen.getByRole('region', { name: 'Compare dock' }));
    expect(dock.getByText('Defensive Dominant')).toBeInTheDocument();
    expect(
      dock.queryByText(highCandidateSnapshot.name!),
    ).not.toBeInTheDocument();

    await waitFor(() =>
      expect(
        new URLSearchParams(router.state.location.search).get('compare'),
      ).toBe('cand-base,target-1'),
    );
    const { pathname, search, hash } = router.state.location;
    expect(pathname).toBe(similarPath);
    expect(new URLSearchParams(search).get('mode')).toBe('trials');
    expect(hash).toBe('#similar');
    expect(loader).toHaveBeenCalledTimes(2);
    unmount();

    const { router: refreshedRouter } = createRouter(pathname + search + hash, {
      ...initialData,
      items: initialData.items.filter(
        ({ snapshot }) => snapshot.id !== 'cand-high',
      ),
    });
    render(<RouterProvider router={refreshedRouter} />);
    const compare = await screen.findByRole('link', { name: 'Compare (2/3)' });
    const compareUrl = new URL(
      compare.getAttribute('href')!,
      'https://example.com',
    );
    expect(compareUrl.searchParams.get('compare')).toBe('cand-base,target-1');
  });

  it('submitting all candidates merges into the primary target and navigates to its overview page', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    let submittedFormData: FormData | null = null;

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId/similar',
          element: (
            <SimilarLoadoutsView
              initialData={mockInitialData}
              userId="user-1"
              characterId="char-1"
            />
          ),
        },
        {
          path: '/profile/:id/c/:characterId/loadouts/:snapshotId',
          element: <div>Target Loadout Overview</div>,
        },
        makeMergeActionRoute((fd) => {
          submittedFormData = fd;
        }),
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/target-1/similar'],
      },
    );

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await user.click(
      screen.getByRole('checkbox', {
        name: /select primed' roaming gamer mode/i,
      }),
    );
    await user.click(
      screen.getByRole('checkbox', { name: /select passive rapid/i }),
    );

    await user.click(
      screen.getByRole('button', { name: /merge selected \(2\)/i }),
    );

    await waitFor(() => {
      expect(mergeSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'target-1' },
        body: { sourceSnapshotIds: ['cand-high', 'cand-base'] },
        headers: {
          Authorization: 'Bearer token-abc',
          'X-User-ID': 'user-1',
        },
      });
    });

    expect(submittedFormData!.get('baseLoadoutId')).toBe('target-1');
    expect(submittedFormData!.getAll('sourceSnapshotIds')).toEqual([
      'cand-high,cand-base',
    ]);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/user-1/c/char-1/loadouts/target-1',
      );
    });
  });

  it('shows merge progress banner while in flight and renders inline error alert on failure', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    let resolveMerge!: (
      val: ReturnType<typeof apiError<OneTrickError>>,
    ) => void;
    vi.mocked(mergeSnapshots).mockImplementationOnce(
      () =>
        new Promise<ReturnType<typeof apiError<OneTrickError>>>((resolve) => {
          resolveMerge = resolve;
        }),
    );

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={mockInitialData} />,
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    const highCheckbox = screen.getByRole('checkbox', {
      name: /select primed' roaming gamer mode/i,
    });
    await user.click(highCheckbox);

    await user.click(
      screen.getByRole('button', { name: /merge selected \(1\)/i }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('merge-progress-banner')).toBeInTheDocument();
    });

    expect(highCheckbox).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /merging \(1\)\.\.\./i }),
    ).toBeDisabled();

    resolveMerge(
      apiError(
        makeOneTrickError({ message: 'Backend temporarily unavailable' }),
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Backend temporarily unavailable',
      );
    });
    expect(highCheckbox).toBeChecked();
  });

  it('displays active Armor Set Bonuses on primary target header and renders match and diff badges on candidates', () => {
    const electrumFourPc: ArmorSetBonus = {
      setHash: 742845781n,
      setName: 'Cruel Electrum',
      activeCount: 4,
      activePerks: [
        {
          requiredSetCount: 2,
          hash: 2562518502n,
          name: 'Primary Survivor',
          description: 'Boosts Primary weapons when allies fall.',
          iconPath: '/icons/survivor.png',
        },
        {
          requiredSetCount: 4,
          hash: 2562518503n,
          name: 'Primary Phantom',
          description: 'Primary final blows hide you from radar.',
          iconPath: '/icons/phantom.png',
        },
      ],
    };

    const audaciaTwoPc: ArmorSetBonus = {
      setHash: 2618364783n,
      setName: 'Per Audacia',
      activeCount: 2,
      activePerks: [
        {
          requiredSetCount: 2,
          hash: 3091068916n,
          name: 'Primary Chain',
          description: 'Primary kills grant stacking mobility and range.',
          iconPath: '/icons/chain.png',
        },
      ],
    };

    const targetWithBonuses = buildTestSnapshot({
      id: 'target-bonuses',
      name: 'Electrum Main',
      armorSetBonuses: [electrumFourPc],
    });

    const matchingCandidate = buildTestSnapshot({
      id: 'cand-match',
      name: 'Electrum Twin',
      armorSetBonuses: [{ ...electrumFourPc, activeCount: 5 }],
    });

    const differingCandidate = buildTestSnapshot({
      id: 'cand-diff',
      name: 'Split Set Alt',
      armorSetBonuses: [
        {
          ...electrumFourPc,
          activeCount: 2,
          activePerks: [electrumFourPc.activePerks[0]],
        },
        audaciaTwoPc,
      ],
    });

    const noBonusCandidate = buildTestSnapshot({
      id: 'cand-none',
      name: 'Legacy Armor Alt',
      armorSetBonuses: [],
    });

    const dataWithBonuses: GetSimilarSnapshotsResponse = {
      target: targetWithBonuses,
      items: [
        {
          snapshot: matchingCandidate,
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
        },
        {
          snapshot: differingCandidate,
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: false,
        },
        {
          snapshot: noBonusCandidate,
          tier: 'base',
          exoticArmorMatch: false,
          powerWeaponMatch: true,
          armorSetBonusMatch: false,
        },
      ],
      stats: {},
      count: {
        'target-bonuses': 12,
        'cand-match': 5,
        'cand-diff': 4,
        'cand-none': 3,
      },
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={dataWithBonuses} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    const primaryBonuses = screen.getByTestId('primary-armor-set-bonuses');
    expect(primaryBonuses).toHaveTextContent('Cruel Electrum');
    expect(primaryBonuses).toHaveTextContent('(4pc)');

    const matchCard = screen.getByTestId('similar-candidate-cand-match');
    expect(matchCard).toHaveTextContent('Set Bonus Match');

    const diffCard = screen.getByTestId('similar-candidate-cand-diff');
    expect(diffCard).toHaveTextContent(
      'Set: Cruel Electrum (2pc) + Per Audacia (2pc)',
    );

    const noneCard = screen.getByTestId('similar-candidate-cand-none');
    expect(noneCard).toHaveTextContent('Set: None');
  });

  it('renders No Set Bonuses badge and comparison tooltips when primary has no set bonuses, with tap-to-toggle support', async () => {
    const user = userEvent.setup();
    const audaciaTwoPc: ArmorSetBonus = {
      setHash: 2618364783n,
      setName: 'Per Audacia',
      activeCount: 2,
      activePerks: [
        {
          requiredSetCount: 2,
          hash: 3091068916n,
          name: 'Primary Chain',
          description: 'Primary kills grant stacking mobility and range.',
          iconPath: '/icons/chain.png',
        },
      ],
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={{
              target: buildTestSnapshot({
                id: 'target-empty',
                name: 'No Set Target',
                armorSetBonuses: [],
              }),
              items: [
                {
                  snapshot: buildTestSnapshot({
                    id: 'cand-empty',
                    name: 'No Set Candidate',
                    armorSetBonuses: [],
                  }),
                  tier: 'high',
                  exoticArmorMatch: true,
                  powerWeaponMatch: true,
                  armorSetBonusMatch: true,
                },
                {
                  snapshot: buildTestSnapshot({
                    id: 'cand-active-vs-empty',
                    name: 'Active Set Candidate',
                    armorSetBonuses: [audaciaTwoPc],
                  }),
                  tier: 'base',
                  exoticArmorMatch: true,
                  powerWeaponMatch: true,
                  armorSetBonusMatch: false,
                },
              ],
              stats: {},
              count: {
                'target-empty': 8,
                'cand-empty': 4,
                'cand-active-vs-empty': 2,
              },
            }}
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    const primaryBonuses = screen.getByTestId('primary-armor-set-bonuses');
    expect(primaryBonuses).toHaveTextContent('No Set Bonus');
    expect(screen.queryByText(/Set Bonuses:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Class Stats:/i)).not.toBeInTheDocument();

    const bothNoneBadge = within(
      screen.getByTestId('similar-candidate-cand-empty'),
    ).getByTestId('armor-set-bonus-diff-badge');
    expect(bothNoneBadge.tagName).toBe('BUTTON');
    expect(bothNoneBadge).toHaveAttribute('type', 'button');
    expect(bothNoneBadge).toHaveTextContent('No Set Bonuses');

    await user.click(bothNoneBadge);
    expect(
      screen.getAllByText('Neither loadout has active Armor Set Bonuses')
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("This Loadout's Set Bonuses").length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText("Primary Target's Set Bonuses"),
    ).not.toBeInTheDocument();

    await user.click(bothNoneBadge);
    expect(
      screen.queryByText('Neither loadout has active Armor Set Bonuses'),
    ).not.toBeInTheDocument();

    const activeVsEmptyBadge = within(
      screen.getByTestId('similar-candidate-cand-active-vs-empty'),
    ).getByTestId('armor-set-bonus-diff-badge');
    await user.click(activeVsEmptyBadge);
    expect(
      screen.getAllByText('Active Armor Set Bonuses (Primary has none)').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("This Loadout's Set Bonuses").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Primary Target's Set Bonuses").length,
    ).toBeGreaterThan(0);
  });

  it('renders matching, differing, and missing candidate comparison tooltips when primary has set bonuses', async () => {
    const user = userEvent.setup();
    const electrumFourPc: ArmorSetBonus = {
      setHash: 742845781n,
      setName: 'Cruel Electrum',
      activeCount: 4,
      activePerks: [
        {
          requiredSetCount: 2,
          hash: 2562518502n,
          name: 'Primary Survivor',
          description: 'Boosts Primary weapons when allies fall.',
          iconPath: '/icons/survivor.png',
        },
        {
          requiredSetCount: 4,
          hash: 2562518503n,
          name: 'Primary Phantom',
          description: 'Primary final blows hide you from radar.',
          iconPath: '/icons/phantom.png',
        },
      ],
    };

    const audaciaTwoPc: ArmorSetBonus = {
      setHash: 2618364783n,
      setName: 'Per Audacia',
      activeCount: 2,
      activePerks: [
        {
          requiredSetCount: 2,
          hash: 3091068916n,
          name: 'Primary Chain',
          description: 'Primary kills grant stacking mobility and range.',
          iconPath: '/icons/chain.png',
        },
      ],
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={{
              target: buildTestSnapshot({
                id: 'target-active',
                name: 'Electrum Target',
                armorSetBonuses: [electrumFourPc],
              }),
              items: [
                {
                  snapshot: buildTestSnapshot({
                    id: 'cand-match-tooltip',
                    name: 'Matching Set',
                    armorSetBonuses: [electrumFourPc],
                  }),
                  tier: 'high',
                  exoticArmorMatch: true,
                  powerWeaponMatch: true,
                  armorSetBonusMatch: true,
                },
                {
                  snapshot: buildTestSnapshot({
                    id: 'cand-diff-tooltip',
                    name: 'Differing Set',
                    armorSetBonuses: [audaciaTwoPc],
                  }),
                  tier: 'high',
                  exoticArmorMatch: true,
                  powerWeaponMatch: true,
                  armorSetBonusMatch: false,
                },
                {
                  snapshot: buildTestSnapshot({
                    id: 'cand-none-tooltip',
                    name: 'No Set vs Active Target',
                    armorSetBonuses: [],
                  }),
                  tier: 'base',
                  exoticArmorMatch: true,
                  powerWeaponMatch: true,
                  armorSetBonusMatch: false,
                },
              ],
              stats: {},
              count: {
                'target-active': 10,
                'cand-match-tooltip': 5,
                'cand-diff-tooltip': 3,
                'cand-none-tooltip': 2,
              },
            }}
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    const matchBadge = within(
      screen.getByTestId('similar-candidate-cand-match-tooltip'),
    ).getByTestId('armor-set-bonus-diff-badge');
    await user.click(matchBadge);
    expect(
      screen.getAllByText(
        'Same Armor Set Bonuses as Primary (Cruel Electrum (4pc))',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("This Loadout's Set Bonuses").length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText("Primary Target's Set Bonuses"),
    ).not.toBeInTheDocument();

    await user.click(matchBadge);

    const diffBadge = within(
      screen.getByTestId('similar-candidate-cand-diff-tooltip'),
    ).getByTestId('armor-set-bonus-diff-badge');
    await user.click(diffBadge);
    expect(
      (
        await screen.findAllByText(
          'Different Armor Set Bonuses than Primary (Cruel Electrum (4pc))',
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText("This Loadout's Set Bonuses")).length,
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText("Primary Target's Set Bonuses")).length,
    ).toBeGreaterThan(0);

    await user.click(diffBadge);

    const noneVsActiveBadge = within(
      screen.getByTestId('similar-candidate-cand-none-tooltip'),
    ).getByTestId('armor-set-bonus-diff-badge');
    await user.click(noneVsActiveBadge);
    expect(
      (
        await screen.findAllByText(
          'No active Armor Set Bonuses (Primary has Cruel Electrum (4pc))',
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText("Primary Target's Set Bonuses")).length,
    ).toBeGreaterThan(0);
  });

  it('does not leak a failed merge error alert when switching to another target loadout', async () => {
    const otherTarget = buildTestSnapshot({
      id: 'target-2',
      name: 'Second Target Loadout',
    });
    const otherData: GetSimilarSnapshotsResponse = {
      target: otherTarget,
      items: mockItems,
      stats: { ...mockStats, 'target-2': mockStats['target-1'] },
      count: { ...mockCounts, 'target-2': 12 },
    };

    function SwitchTargetHarness() {
      const [currentData, setCurrentData] = useState(mockInitialData);
      return (
        <>
          <button type="button" onClick={() => setCurrentData(otherData)}>
            Switch Target
          </button>
          <SimilarLoadoutsView initialData={currentData} />
        </>
      );
    }

    vi.mocked(getAuth).mockResolvedValueOnce(mockAuth);
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'Merge failed for target 1' })),
    );

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SwitchTargetHarness />,
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await user.click(
      screen.getByRole('checkbox', {
        name: /select primed' roaming gamer mode/i,
      }),
    );
    await user.click(
      screen.getByRole('button', { name: /merge selected \(1\)/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Merge failed for target 1',
      );
    });

    await user.click(screen.getByRole('button', { name: /switch target/i }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('preserves Exotic rarity on Power Weapon diff badges for Exotic heavy weapons', () => {
    const exoticPowerCandidate = buildTestSnapshot({
      id: 'cand-exotic-power',
      name: 'Pressure',
      powerName: 'Legend of Acrius',
      powerHash: 9901n,
    });
    const powerItem = exoticPowerCandidate.loadout?.[POWER_BUCKET];
    if (powerItem) {
      powerItem.details.baseInfo.tierType = 6;
      powerItem.details.baseInfo.tierTypeName = 'Exotic';
    }

    const exoticPowerData: GetSimilarSnapshotsResponse = {
      ...mockInitialData,
      items: [
        makeSimilarSnapshot({
          snapshot: exoticPowerCandidate,
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: false,
          armorSetBonusMatch: true,
        }),
      ],
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: <SimilarLoadoutsView initialData={exoticPowerData} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    const powerDiffBtn = screen.getByRole('button', {
      name: /Power: Legend of Acrius/i,
    });
    expect(powerDiffBtn).toHaveAttribute('data-diff-kind', 'power');
    expect(powerDiffBtn).toHaveAttribute('data-rarity', 'exotic');
  });
});

describe('SimilarLoadoutsView with similarityV2Enabled', () => {
  const targetSnapshot = makeSnapshot({
    id: 'v2-target',
    name: 'Primary Solar Hunter',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  });

  const cleanHighItem = makeSimilarSnapshot({
    snapshot: makeSnapshot({ id: 'v2-clean-high', name: 'Exact Match Roll' }),
    tier: 'high',
    exoticArmorMatch: true,
    powerWeaponMatch: true,
    armorSetBonusMatch: true,
    weaponTraits: {
      kinetic: {
        available: true,
        match: true,
        target: [{ hash: 1n, name: 'Lone Wolf' }],
        candidate: [{ hash: 1n, name: 'Lone Wolf' }],
      },
      energy: {
        available: true,
        match: true,
        target: [{ hash: 2n, name: 'Closing Time' }],
        candidate: [{ hash: 2n, name: 'Closing Time' }],
      },
    },
    armorSets: {
      available: true,
      bonusMatch: true,
      pieceMatch: true,
      targetSets: [{ setHash: 10n, setName: 'Iron Banner', pieceCount: 4 }],
      candidateSets: [{ setHash: 10n, setName: 'Iron Banner', pieceCount: 4 }],
    },
    subclass: {
      super: { available: true, match: true },
      aspects: { available: true, match: true },
      fragments: { available: true, match: true },
    },
    armorMods: {
      helmet: { available: true, match: true },
      gauntlets: { available: true, match: true },
      chest: { available: true, match: true },
      legs: { available: true, match: true },
      classItem: { available: true, match: true },
    },
  });

  const mismatchedHighGuardItem = makeSimilarSnapshot({
    snapshot: makeSnapshot({
      id: 'v2-perk-swap',
      name: 'Perk Swapped Candidate',
    }),
    tier: 'base',
    exoticArmorMatch: true,
    powerWeaponMatch: true,
    armorSetBonusMatch: true,
    weaponTraits: {
      kinetic: {
        available: true,
        match: false,
        target: [
          { hash: 1n, name: 'Lone Wolf' },
          { hash: 1n, name: 'Lone Wolf' },
        ],
        candidate: [
          { hash: 1n, name: 'Lone Wolf' },
          { hash: 3n, name: 'Keep Away' },
        ],
        removed: [{ hash: 1n, name: 'Lone Wolf' }],
        added: [{ hash: 3n, name: 'Keep Away' }],
      },
      energy: { available: false, match: false },
    },
    armorSets: {
      available: true,
      bonusMatch: true,
      pieceMatch: false,
      targetSets: [{ setHash: 10n, setName: 'Iron Banner', pieceCount: 4 }],
      candidateSets: [{ setHash: 10n, setName: 'Iron Banner', pieceCount: 2 }],
    },
    subclass: {
      super: {
        available: true,
        match: false,
        removed: [{ hash: 11n, name: 'Golden Gun' }],
        added: [{ hash: 12n, name: 'Blade Barrage' }],
      },
      aspects: { available: false, match: false },
      fragments: { available: true, match: true },
    },
  });

  const unavailableLegacyItem = makeSimilarSnapshot({
    snapshot: makeSnapshot({
      id: 'v2-legacy',
      name: 'Legacy Missing Metadata',
    }),
    tier: 'high',
    exoticArmorMatch: true,
    powerWeaponMatch: true,
    armorSetBonusMatch: true,
    weaponTraits: {
      kinetic: { available: false, match: false },
      energy: { available: true, match: true },
    },
    armorSets: {
      available: false,
      bonusMatch: false,
      pieceMatch: false,
    },
    subclass: {
      super: { available: false, match: false },
      aspects: { available: false, match: false },
      fragments: { available: false, match: false },
    },
  });

  const v2Data: GetSimilarSnapshotsResponse = {
    target: targetSnapshot,
    items: [cleanHighItem, mismatchedHighGuardItem, unavailableLegacyItem],
    stats: {},
    count: {
      'v2-target': 10,
      'v2-clean-high': 5,
      'v2-perk-swap': 4,
      'v2-legacy': 2,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(mockAuth);
  });

  it('renders V2 group descriptions, gear/perk/set/subclass/unavailable badges, and guards Select All High Similarity', async () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={v2Data}
            similarityV2Enabled={true}
            userId="user-1"
            characterId="char-1"
          />
        ),
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    expect(
      screen.getByText(
        /active weapon traits, Exotic Armor, armor set bonuses, and Subclass Super, Aspects & Fragments/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/unavailable gear data/i)).toBeInTheDocument();

    const perkSwapCard = screen.getByTestId('similar-candidate-v2-perk-swap');
    expect(
      within(perkSwapCard).getByTestId('weapon-trait-diff-kinetic'),
    ).toHaveTextContent('Kinetic Traits Differ');
    expect(
      within(perkSwapCard).getByTestId('weapon-trait-diff-energy'),
    ).toHaveTextContent('Energy Traits Unavailable');
    expect(
      within(perkSwapCard).getByTestId('armor-set-bonus-diff-badge'),
    ).toHaveTextContent('Set Pieces Differ');
    expect(
      within(perkSwapCard).getByTestId('subclass-unavailable-badge'),
    ).toHaveTextContent('Aspects Unavailable');
    expect(
      within(perkSwapCard).getByTestId('subclass-diff-badge'),
    ).toHaveTextContent('Super Differ');

    const legacyCard = screen.getByTestId('similar-candidate-v2-legacy');
    expect(
      within(legacyCard).getByTestId('armor-set-bonus-diff-badge'),
    ).toHaveTextContent('Set Bonuses Unavailable');

    expect(
      screen.getByTestId('compare-panel-v2-clean-high'),
    ).not.toHaveAttribute('open');
    expect(screen.getByTestId('compare-panel-v2-perk-swap')).toHaveAttribute(
      'open',
    );
    const kineticRow = within(
      screen.getByTestId('compare-panel-v2-perk-swap'),
    ).getByTestId('compare-row-kinetic');
    expect(kineticRow).toHaveAttribute('data-diff-state', 'differ');
    const [removedTrait, ...matchedTraits] =
      within(kineticRow).getAllByText('Lone Wolf');
    expect(removedTrait.closest('li')).toHaveAttribute('data-changed', 'true');
    expect(matchedTraits).toHaveLength(2);
    for (const trait of matchedTraits) {
      expect(trait.closest('li')).not.toHaveAttribute('data-changed');
    }
    expect(
      within(screen.getByTestId('compare-panel-v2-legacy')).getByTestId(
        'compare-row-armor-sets',
      ),
    ).toHaveTextContent('Unavailable');

    await user.click(
      within(perkSwapCard).getByRole('button', { name: 'View Loadout' }),
    );
    const sheet = await screen.findByTestId('similar-loadout-sheet');
    expect(sheet).toHaveTextContent('Perk Swapped Candidate');
    expect(
      within(sheet).getByRole('link', { name: 'Open Full Loadout Page' }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-1/loadouts/v2-perk-swap');
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));

    await user.click(
      screen.getByRole('button', { name: 'Select All High Similarity' }),
    );

    expect(
      screen.getByRole('checkbox', { name: 'Select Exact Match Roll' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Legacy Missing Metadata' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Perk Swapped Candidate' }),
    ).not.toBeChecked();
  });

  it.each([false, true])('merge retry (%s)', async (enabled) => {
    vi.mocked(mergeSnapshots)
      .mockResolvedValueOnce(
        apiError(
          makeOneTrickError({
            message: 'Server merge conflict',
          }) as OneTrickError,
          500,
        ),
      )
      .mockResolvedValueOnce(apiOk(true));

    const singleCandidateData: GetSimilarSnapshotsResponse = {
      ...v2Data,
      items: [
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'v2-perk-swap',
            name: 'Perk Swapped Candidate',
          }),
          tier: 'base',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
          weaponTraits: {
            kinetic: {
              available: true,
              match: false,
              removed: [{ hash: 1n, name: 'Lone Wolf' }],
              added: [{ hash: 3n, name: 'Keep Away' }],
            },
            energy: { available: false, match: false },
          },
          armorSets: {
            available: false,
            bonusMatch: false,
            pieceMatch: false,
          },
          subclass: {
            super: { available: true, match: true },
            aspects: { available: true, match: true },
            fragments: { available: true, match: true },
          },
        }),
      ],
    };

    const router = createMemoryRouter(
      [
        {
          path: '/profile/user-1/c/char-1/loadouts/v2-target/similar',
          element: (
            <SimilarLoadoutsView
              initialData={singleCandidateData}
              similarityV2Enabled={true}
              mergedBuildReviewEnabled={enabled}
              userId="user-1"
              characterId="char-1"
            />
          ),
        },
        {
          path: '/profile/user-1/c/char-1/loadouts/v2-target',
          element: <div>Primary Loadout Page</div>,
        },
        makeMergeActionRoute(),
      ],
      {
        initialEntries: ['/profile/user-1/c/char-1/loadouts/v2-target/similar'],
      },
    );

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    const checkbox = screen.getByRole('checkbox', {
      name: 'Select Perk Swapped Candidate',
    });
    await user.click(checkbox);
    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (1)' }),
    );

    expect(mergeSnapshots).not.toHaveBeenCalled();

    const dialog = await screen.findByTestId('similar-loadouts-confirm-dialog');
    expect(dialog).toHaveTextContent('Review & Confirm Merge');
    const warning = within(dialog).getByTestId('confirm-merge-warning');
    expect(warning).toHaveTextContent(
      /reassigns match history across all PvP modes and sessions/i,
    );
    expect(warning.textContent?.includes('Merged tab')).toBe(enabled);
    expect(dialog).toHaveTextContent('Primary Solar Hunter');
    expect(dialog).toHaveTextContent('Perk Swapped Candidate');
    expect(dialog).toHaveTextContent('Kinetic Traits Differ');
    expect(dialog).toHaveTextContent('Lone Wolf -> Keep Away');
    expect(dialog).toHaveTextContent('Energy Traits Unavailable');
    expect(dialog).toHaveTextContent('Armor Set Data Unavailable');
    expect(
      within(dialog).getByTestId('confirm-unavailable-warning'),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Back / Cancel' }),
    );
    expect(
      screen.queryByTestId('similar-loadouts-confirm-dialog'),
    ).not.toBeInTheDocument();
    expect(checkbox).toBeChecked();

    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (1)' }),
    );
    const retryDialog = await screen.findByTestId(
      'similar-loadouts-confirm-dialog',
    );
    await user.click(
      within(retryDialog).getByRole('button', { name: 'Confirm Merge' }),
    );

    await waitFor(() => {
      expect(
        within(retryDialog).getByTestId('confirm-merge-error'),
      ).toHaveTextContent('Server merge conflict');
    });
    expect(retryDialog).toBeInTheDocument();

    await user.click(
      within(retryDialog).getByRole('button', { name: 'Confirm Merge' }),
    );

    await waitFor(() => {
      expect(screen.getByText('Primary Loadout Page')).toBeInTheDocument();
    });
    expect(mergeSnapshots).toHaveBeenCalledTimes(2);
  });

  it('derives V2 armor set labels and headings from item.armorSets and shows active bonus perks', async () => {
    const manifestFallbackData: GetSimilarSnapshotsResponse = {
      target: makeSnapshot({ id: 'fb-target', name: 'Target Fallback' }),
      items: [
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'fb-match',
            name: 'Fallback Match',
            armorSetBonuses: [],
          }),
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
          weaponTraits: {
            kinetic: { available: true, match: true },
            energy: { available: true, match: true },
          },
          armorSets: {
            available: true,
            bonusMatch: true,
            pieceMatch: true,
            targetSets: [
              {
                setHash: 10n,
                setName: 'Iron Banner',
                pieceCount: 2,
                activePerks: [
                  {
                    hash: 101n,
                    name: 'Iron Resolve',
                    description: 'desc',
                    iconPath: '',
                    requiredSetCount: 2,
                  },
                ],
              },
            ],
            candidateSets: [
              {
                setHash: 10n,
                setName: 'Iron Banner',
                pieceCount: 2,
                activePerks: [
                  {
                    hash: 101n,
                    name: 'Iron Resolve',
                    description: 'desc',
                    iconPath: '',
                    requiredSetCount: 2,
                  },
                ],
              },
            ],
          },
          subclass: {
            super: { available: true, match: true },
            aspects: { available: true, match: true },
            fragments: { available: true, match: true },
          },
        }),
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'fb-diff',
            name: 'Fallback Diff',
            armorSetBonuses: [],
          }),
          tier: 'base',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: false,
          weaponTraits: {
            kinetic: { available: true, match: true },
            energy: { available: true, match: true },
          },
          armorSets: {
            available: true,
            bonusMatch: false,
            pieceMatch: false,
            targetSets: [
              {
                setHash: 10n,
                setName: 'Iron Banner',
                pieceCount: 4,
                activePerks: [
                  {
                    hash: 101n,
                    name: 'Iron Resolve',
                    description: 'desc',
                    iconPath: '',
                    requiredSetCount: 2,
                  },
                  {
                    hash: 102n,
                    name: 'Iron Grip',
                    description: 'desc',
                    iconPath: '',
                    requiredSetCount: 4,
                  },
                ],
              },
            ],
            candidateSets: [
              {
                setHash: 10n,
                setName: 'Iron Banner',
                pieceCount: 2,
                activePerks: [
                  {
                    hash: 101n,
                    name: 'Iron Resolve',
                    description: 'desc',
                    iconPath: '',
                    requiredSetCount: 2,
                  },
                ],
              },
            ],
          },
          subclass: {
            super: { available: true, match: true },
            aspects: { available: true, match: true },
            fragments: { available: true, match: true },
          },
        }),
      ],
      stats: {},
      count: { 'fb-target': 5, 'fb-match': 3, 'fb-diff': 2 },
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={manifestFallbackData}
            similarityV2Enabled={true}
            userId="user-1"
            characterId="char-1"
          />
        ),
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    expect(
      within(screen.getByTestId('similar-candidate-fb-match')).getByTestId(
        'armor-set-bonus-diff-badge',
      ),
    ).toHaveTextContent('Set Bonus Match');

    const diffBadge = within(
      screen.getByTestId('similar-candidate-fb-diff'),
    ).getByTestId('armor-set-bonus-diff-badge');
    await user.click(diffBadge);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(
      'Different Armor Set Bonuses than Primary',
    );
    expect(tooltip).toHaveTextContent('Iron Resolve (2pc)');
    expect(tooltip).toHaveTextContent('Iron Grip (4pc)');

    await user.click(
      screen.getByRole('checkbox', { name: 'Select Fallback Diff' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (1)' }),
    );
    const dialog = await screen.findByTestId('similar-loadouts-confirm-dialog');
    expect(dialog).toHaveTextContent('Armor Set Bonuses Differ');
    expect(dialog).toHaveTextContent('Iron Grip (4pc) -> None');
    expect(dialog).toHaveTextContent('Armor Set Piece Counts Differ');
  });

  it('fails closed in Select All High and warns in Review & Confirm when V2 sections are omitted', async () => {
    const omittedData: GetSimilarSnapshotsResponse = {
      target: targetSnapshot,
      items: [
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'omitted-high',
            name: 'Unverified High Candidate',
          }),
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
        }),
      ],
      stats: {},
      count: { 'v2-target': 5, 'omitted-high': 2 },
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={omittedData}
            similarityV2Enabled={true}
            userId="user-1"
            characterId="char-1"
          />
        ),
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('button', { name: 'Select All High Similarity' }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole('checkbox', {
        name: 'Select Unverified High Candidate',
      }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (1)' }),
    );
    const dialog = await screen.findByTestId('similar-loadouts-confirm-dialog');
    expect(
      within(dialog).getByTestId('confirm-unavailable-warning'),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Weapon Trait Data Unavailable');
    expect(dialog).toHaveTextContent('Armor Set Data Unavailable');
    expect(dialog).toHaveTextContent('Subclass Data Unavailable');
    expect(dialog).toHaveTextContent('Armor Mod Data Unavailable');
  });

  it('surfaces armor mod swaps (including stacked duplicates) in High Similarity, Compare with Primary, and Review & Confirm while keeping Select All High enabled', async () => {
    const modSwapData: GetSimilarSnapshotsResponse = {
      target: targetSnapshot,
      items: [
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'mod-swap',
            name: 'Holster Swap Build',
          }),
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
          weaponTraits: {
            kinetic: { available: true, match: true },
            energy: { available: true, match: true },
          },
          armorSets: {
            available: true,
            bonusMatch: true,
            pieceMatch: true,
          },
          subclass: {
            super: { available: true, match: true },
            aspects: { available: true, match: true },
            fragments: { available: true, match: true },
          },
          armorMods: {
            helmet: { available: true, match: true },
            gauntlets: { available: true, match: true },
            chest: {
              available: true,
              match: false,
              target: [
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
              ],
              candidate: [
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
              ],
              removed: [
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
                { hash: 2407398462n, name: 'Kinetic Ammo Generation' },
              ],
            },
            legs: {
              available: true,
              match: false,
              target: [
                { hash: 1180408010n, name: 'Health Mod' },
                { hash: 3775916472n, name: 'Solar Holster' },
              ],
              candidate: [
                { hash: 1180408010n, name: 'Health Mod' },
                { hash: 4294909663n, name: 'Arc Holster' },
              ],
              removed: [{ hash: 3775916472n, name: 'Solar Holster' }],
              added: [{ hash: 4294909663n, name: 'Arc Holster' }],
            },
            classItem: { available: true, match: true },
          },
        }),
        makeSimilarSnapshot({
          snapshot: makeSnapshot({
            id: 'mod-missing',
            name: 'Legacy Missing Armor Mods',
          }),
          tier: 'high',
          exoticArmorMatch: true,
          powerWeaponMatch: true,
          armorSetBonusMatch: true,
          weaponTraits: {
            kinetic: { available: true, match: true },
            energy: { available: true, match: true },
          },
          armorSets: {
            available: true,
            bonusMatch: true,
            pieceMatch: true,
          },
          subclass: {
            super: { available: true, match: true },
            aspects: { available: true, match: true },
            fragments: { available: true, match: true },
          },
          armorMods: {
            helmet: { available: true, match: true },
            gauntlets: { available: true, match: true },
            chest: { available: true, match: true },
            legs: { available: false, match: false },
            classItem: { available: true, match: true },
          },
        }),
      ],
      stats: {},
      count: { 'v2-target': 5, 'mod-swap': 3, 'mod-missing': 1 },
    };

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SimilarLoadoutsView
            initialData={modSwapData}
            similarityV2Enabled={true}
            userId="user-1"
            characterId="char-1"
          />
        ),
      },
      makeMergeActionRoute(),
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    const swapCard = screen.getByTestId('similar-candidate-mod-swap');
    const modBadge = within(swapCard).getByTestId('armor-mod-diff-badge');
    expect(modBadge).toHaveAttribute('data-diff-state', 'differ');
    expect(modBadge).toHaveTextContent('Armor Mods Differ (Chest, Legs)');

    const legsRow = within(swapCard).getByTestId('compare-row-legs-mods');
    expect(legsRow).toHaveAttribute('data-diff-state', 'differ');
    expect(legsRow).toHaveTextContent('Solar Holster');
    expect(legsRow).toHaveTextContent('Arc Holster');
    const matchingModSummary = within(legsRow).getByText('+1 matching mod');
    const healthMod = within(legsRow).getByText('Health Mod');
    expect(healthMod).not.toBeVisible();
    await user.click(matchingModSummary);
    expect(healthMod).toBeVisible();

    const chestRow = within(swapCard).getByTestId('compare-row-chest-mods');
    const chestChangedChips = chestRow.querySelectorAll(
      '[data-changed="true"]',
    );
    expect(chestChangedChips).toHaveLength(2);
    expect(chestRow).toHaveTextContent('+1 matching mod');

    const comparePanel = within(swapCard).getByTestId('compare-panel-mod-swap');
    expect(comparePanel).toHaveAttribute('open');
    expect(comparePanel).toHaveTextContent('2 differences');
    const matchedGearSummary = within(comparePanel).getByText(
      'Show matched gear (8)',
    );
    const kineticRow = within(comparePanel).getByTestId('compare-row-kinetic');
    expect(kineticRow).not.toBeVisible();
    await user.click(matchedGearSummary);
    expect(kineticRow).toBeVisible();

    const matchedToggle = within(swapCard).getByRole('button', {
      name: '6 matched',
    });
    expect(matchedToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(matchedToggle);
    expect(matchedToggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(swapCard).getByRole('button', { name: 'Hide matched' }),
    ).toBeInTheDocument();

    const missingCard = screen.getByTestId('similar-candidate-mod-missing');
    expect(
      within(missingCard).getByTestId('armor-mod-diff-badge'),
    ).toHaveTextContent('Armor Mods Unavailable (Legs)');
    expect(
      within(missingCard).getByTestId('compare-row-legs-mods'),
    ).toHaveAttribute('data-diff-state', 'unavailable');

    const selectAllHigh = screen.getByRole('button', {
      name: 'Select All High Similarity',
    });
    expect(selectAllHigh).toBeEnabled();
    await user.click(selectAllHigh);
    expect(
      screen.getByRole('checkbox', { name: 'Select Holster Swap Build' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', {
        name: 'Select Legacy Missing Armor Mods',
      }),
    ).toBeChecked();

    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (2)' }),
    );
    const dialog = await screen.findByTestId('similar-loadouts-confirm-dialog');
    expect(dialog).toHaveTextContent('Legs Mods Differ');
    expect(dialog).toHaveTextContent('Solar Holster -> Arc Holster');
    expect(dialog).toHaveTextContent('Chest Mods Differ');
    expect(dialog).toHaveTextContent('2x Kinetic Ammo Generation -> None');
    expect(dialog).toHaveTextContent('Legs Mods Unavailable');
    expect(
      within(dialog).getByTestId('confirm-unavailable-warning'),
    ).toBeInTheDocument();
  });
});
