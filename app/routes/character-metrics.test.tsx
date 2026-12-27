import '@testing-library/jest-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { subDays, subHours } from 'date-fns';
import type { ComponentProps } from 'react';
import {
  MemoryRouter,
  Outlet,
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
  useLocation,
  useParams,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CharacterTelemetryResponse,
  type GameMode,
  type TelemetryExoticArmorSummary,
  type TelemetryMatch,
  type TelemetrySnapshotSummary,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';
import {
  apiError,
  apiOk,
  makeCharacter,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import { makeLoaderArgs } from '~/test/router-helpers';
import {
  makeCharacterTelemetry,
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import {
  CharacterMetrics,
  loader,
  shouldRevalidate,
} from './character-metrics';

type CharacterMetricsProps = ComponentProps<typeof CharacterMetrics>;

const DEFAULT_PARAMS = { id: 'user-1', characterId: 'char-1' };

function makeCharacterMetricsProps(
  loaderData: Omit<
    CharacterMetricsProps['loaderData'],
    'loadoutFiltersEnabled'
  > &
    Partial<Pick<CharacterMetricsProps['loaderData'], 'loadoutFiltersEnabled'>>,
  params: CharacterMetricsProps['params'] = DEFAULT_PARAMS,
): CharacterMetricsProps {
  return {
    loaderData: { loadoutFiltersEnabled: false, ...loaderData },
    params,
  } as CharacterMetricsProps;
}

function LocationSearchProbe() {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
}

type TestUser = ReturnType<typeof userEvent.setup>;

async function applyFilters(user: TestUser) {
  await user.click(screen.getByRole('button', { name: /^Apply/i }));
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

const mockUseOptionalProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useOptionalProfileData: () => mockUseOptionalProfileData(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getCharacterTelemetry: vi.fn(),
  };
});

function makeCharacterMatch(
  id: string,
  location: string,
  kills: number,
  deaths: number,
  won: boolean,
  options?: {
    snapshotId?: string;
    originalSnapshotId?: string;
    estimatedGameMode?: GameMode;
    weaponKills?: Record<string, number>;
    weaponPrecisionKills?: Record<string, number>;
  },
): TelemetryMatch {
  return makeTelemetryMatch({
    activityId: `act-${id}`,
    period: new Date(`2026-10-0${id.slice(-1)}T12:00:00Z`),
    location,
    activity: 'Trials of Osiris',
    estimatedGameMode: options?.estimatedGameMode ?? 'trials',
    kills,
    deaths,
    assists: 4,
    won,
    snapshotId: options?.snapshotId,
    originalSnapshotId: options?.originalSnapshotId,
    snapshotConfidence: options?.snapshotId ? 'high' : undefined,
    weaponKills: options?.weaponKills,
    weaponPrecisionKills: options?.weaponPrecisionKills,
  });
}

describe('character-metrics route loader and component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOptionalProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      profile: makeProfile({
        id: 'user-1',
        displayName: 'Zone 6 Weegee',
        characters: [makeCharacter({ id: 'char-1', class: 'Hunter' })],
      }),
    });
  });

  it('fetches character telemetry in a single request and returns matches, snapshots, totalCount, and truncated', async () => {
    const matches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeCharacterMatch('2', 'Burnout', 16, 10, true),
    ];

    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(
        makeCharacterTelemetry({
          matches,
          snapshots: {
            'snap-a': makeTelemetrySnapshotSummary({
              id: 'snap-a',
              name: 'Prismatic Hand Cannon',
            }),
          },
          weapons: {
            '1001': makeTelemetryWeaponSummary({
              itemHash: 1001n,
              name: 'Ace of Spades',
              itemTypeDisplayName: 'Hand Cannon',
              tierType: 6,
            }),
          },
          totalCount: 614,
          truncated: true,
        }),
      ),
    );

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request: 'http://localhost/profile/user-1/c/char-1/metrics',
      }),
    );

    expect(getCharacterTelemetry).toHaveBeenCalledTimes(1);
    expect(getCharacterTelemetry).toHaveBeenCalledWith({
      path: { userId: 'user-1', characterId: 'char-1' },
    });
    expect(res.error).toBeUndefined();
    expect(res.matches).toHaveLength(2);
    expect(res.snapshots['snap-a']?.name).toBe('Prismatic Hand Cannon');
    expect(res.weapons['1001']?.name).toBe('Ace of Spades');
    expect(res.hasWeaponTelemetry).toBe(true);
    expect(res.totalCount).toBe(614);
    expect(res.truncated).toBe(true);
  });

  it('distinguishes enriched empty weapons dictionary from legacy responses without weapons', async () => {
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(
        makeCharacterTelemetry({
          matches: [makeCharacterMatch('1', 'Javelin-4', 8, 4, true)],
          snapshots: {},
          weapons: {},
          totalCount: 1,
          truncated: false,
        }),
      ),
    );

    const enriched = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request: 'http://localhost/profile/user-1/c/char-1/metrics',
      }),
    );
    expect(enriched.hasWeaponTelemetry).toBe(true);

    const legacyTelemetry: CharacterTelemetryResponse = makeCharacterTelemetry({
      matches: [makeCharacterMatch('1', 'Javelin-4', 8, 4, true)],
      snapshots: {},
      totalCount: 1,
      truncated: false,
    });
    delete (legacyTelemetry as Partial<CharacterTelemetryResponse>).weapons;

    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(legacyTelemetry),
    );

    const legacy = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request: 'http://localhost/profile/user-1/c/char-1/metrics',
      }),
    );
    expect(legacy.hasWeaponTelemetry).toBe(false);
  });

  it('returns error state when getCharacterTelemetry fails', async () => {
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'Internal Server Error' })),
    );

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request: 'http://localhost/profile/user-1/c/char-1/metrics',
      }),
    );

    expect(res.error).toBe('Failed to load character metrics');
    expect(res.matches).toEqual([]);
    expect(res.totalCount).toBe(0);
    expect(res.truncated).toBe(false);
  });

  it('returns error state when getCharacterTelemetry rejects with a network error', async () => {
    vi.mocked(getCharacterTelemetry).mockRejectedValueOnce(
      new Error('connect ECONNREFUSED'),
    );

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request: 'http://localhost/profile/user-1/c/char-1/metrics',
      }),
    );

    expect(res.error).toBe('Failed to load character metrics');
    expect(res.matches).toEqual([]);
    expect(res.snapshots).toEqual({});
    expect(res.totalCount).toBe(0);
    expect(res.truncated).toBe(false);
  });

  it('renders CharacterMetrics trend panel, all-loadout map telemetry, unmatched matches, and truncation notice', () => {
    const matches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeCharacterMatch('2', 'Javelin-4', 16, 8, true, {
        snapshotId: 'snap-a',
      }),
      makeCharacterMatch('3', 'Cirrus Plaza', 6, 14, false, {
        snapshotId: 'snap-b',
      }),
      makeCharacterMatch('4', 'Cirrus Plaza', 7, 13, false),
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics?view=all']}>
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots: {
              'snap-a': makeTelemetrySnapshotSummary({
                id: 'snap-a',
                name: 'Prismatic HC',
              }),
              'snap-b': makeTelemetrySnapshotSummary({
                id: 'snap-b',
                name: 'Void SMG',
              }),
            },
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 614,
            truncated: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'Hunter Metrics' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing most recent 4 of 614 tracked matches.',
    );
    expect(screen.getByText('All-Loadout Map Telemetry')).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /Prismatic HC/i }).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Cirrus Plaza').length).toBeGreaterThan(0);
  });

  it('omits truncation notice when history is not truncated and filters client-side by estimatedGameMode', async () => {
    const user = userEvent.setup();
    const matches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
        estimatedGameMode: 'trials',
      }),
      makeCharacterMatch('2', 'Midtown', 20, 10, true, {
        snapshotId: 'snap-a',
        estimatedGameMode: 'quickplay',
      }),
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics?view=all']}>
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots: {
              'snap-a': makeTelemetrySnapshotSummary({
                id: 'snap-a',
                name: 'Prismatic HC',
              }),
            },
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 2,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Midtown').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Trials$/i }));

    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.queryByText('Midtown')).not.toBeInTheDocument();
  });

  it('renders empty state when no matches are recorded yet', () => {
    render(
      <MemoryRouter>
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 0,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No Metrics Recorded Yet')).toBeInTheDocument();
  });

  it('filters by Kinetic, Energy, and pre-merge Exotic Armor with cross-facet narrowing, URL sync, and Metrics Kills weapon kill share', async () => {
    const user = userEvent.setup();

    const ace = makeTelemetryWeaponSummary({
      itemHash: 1001n,
      name: 'Ace of Spades',
      icon: '/img/ace.png',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    });
    const compact = makeTelemetryWeaponSummary({
      itemHash: 1002n,
      name: 'Compact Defender',
      icon: '/img/compact.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Sidearm',
      tierType: 5,
    });
    const matador = makeTelemetryWeaponSummary({
      itemHash: 1003n,
      name: 'Matador 64',
      icon: '/img/matador.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    });
    const jade = makeTelemetryWeaponSummary({
      itemHash: 1004n,
      name: 'The Jade Rabbit',
      icon: '/img/jade.png',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Scout Rifle',
      tierType: 6,
    });
    const iceBreaker = makeTelemetryWeaponSummary({
      itemHash: 1005n,
      name: 'Ice Breaker',
      icon: '/img/icebreaker.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Sniper Rifle',
      tierType: 6,
    });
    const stompees: TelemetryExoticArmorSummary = {
      itemHash: 2001n,
      name: 'St0mp-EE5',
      icon: '/img/stompees.png',
      bucketHash: 20886954n,
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
    };
    const wormhusk: TelemetryExoticArmorSummary = {
      itemHash: 2002n,
      name: 'Wormhusk Crown',
      icon: '/img/wormhusk.png',
      bucketHash: 3448274439n,
      itemTypeDisplayName: 'Helmet',
      tierType: 6,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-merged': makeTelemetrySnapshotSummary({
        id: 'snap-merged',
        name: 'Ace + Compact',
        kinetic: ace,
        energy: compact,
        exoticArmor: stompees,
      }),
      'snap-premerge': makeTelemetrySnapshotSummary({
        id: 'snap-premerge',
        name: 'Ace + Compact (Wormhusk)',
        kinetic: ace,
        energy: compact,
        exoticArmor: wormhusk,
      }),
      'snap-ace-icebreaker': makeTelemetrySnapshotSummary({
        id: 'snap-ace-icebreaker',
        name: 'Ace + Ice Breaker',
        kinetic: ace,
        energy: iceBreaker,
        exoticArmor: stompees,
      }),
      'snap-scout': makeTelemetrySnapshotSummary({
        id: 'snap-scout',
        name: 'Jade + Matador',
        kinetic: jade,
        energy: matador,
        exoticArmor: stompees,
      }),
    };

    const weapons: Record<string, TelemetryWeaponSummary> = {
      '1001': ace,
      '1002': compact,
      '1003': matador,
      '1004': jade,
      '1005': iceBreaker,
    };

    const matches: TelemetryMatch[] = [
      makeCharacterMatch('1', 'Javelin-4', 20, 10, true, {
        snapshotId: 'snap-merged',
        originalSnapshotId: 'snap-premerge',
        weaponKills: { '1001': 12, '1002': 4 },
      }),
      makeCharacterMatch('2', 'Eternity', 10, 10, false, {
        snapshotId: 'snap-scout',
        weaponKills: { '1004': 7 },
      }),
      makeCharacterMatch('3', 'Burnout', 10, 5, true, {
        weaponKills: { '1002': 6 },
      }),
      makeCharacterMatch('4', 'Midtown', 15, 7, true, {
        snapshotId: 'snap-ace-icebreaker',
        weaponKills: { '1001': 9, '1005': 4 },
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={['/profile/user-1/c/char-1/metrics?energyType=Shotgun']}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons,
            hasWeaponTelemetry: true,
            totalCount: 4,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?energyType=Shotgun',
    );
    expect(screen.getAllByText('Eternity').length).toBeGreaterThan(0);
    expect(screen.queryByText('Javelin-4')).not.toBeInTheDocument();
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();

    const totalsStrip = screen.getByLabelText('Combat totals');
    await user.click(
      within(totalsStrip).getByRole('button', {
        name: /weapon kill breakdown/i,
      }),
    );
    const dialog = within(
      screen.getByRole('dialog', { name: 'Weapon kill breakdown' }),
    );
    expect(dialog.getByText('The Jade Rabbit')).toBeInTheDocument();
    expect(dialog.getByText('7 of 10 kills (70%)')).toBeInTheDocument();
    expect(dialog.getByText('Abilities / Other')).toBeInTheDocument();
    expect(dialog.getByText('3 of 10 kills (30%)')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear gear' }));

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: /Ace of Spades/i }));
    await applyFilters(user);
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1001',
    );

    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    const energyList = screen.getByRole('listbox', { name: 'Energy' });
    expect(
      within(energyList).queryByRole('option', { name: /Matador 64/i }),
    ).not.toBeInTheDocument();
    expect(
      within(energyList).getByRole('option', { name: /Ice Breaker/i }),
    ).toBeInTheDocument();
    await user.click(
      within(energyList).getByRole('option', { name: /Compact Defender/i }),
    );

    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1001&energy=1002',
    );
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.queryByText('Midtown')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Filter by Exotic Armor' }),
    );
    const exoticList = screen.getByRole('listbox', { name: 'Exotic Armor' });
    expect(
      within(exoticList).queryByRole('option', { name: /St0mp-EE5/i }),
    ).not.toBeInTheDocument();
    await user.click(
      within(exoticList).getByRole('option', { name: /Wormhusk Crown/i }),
    );

    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1001&energy=1002&exotic=2002',
    );
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();
  });

  it('hydrates bookmarked gear filter URL parameters on initial render and recovers from empty intersection', async () => {
    const user = userEvent.setup();
    const ace = makeTelemetryWeaponSummary({
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    });
    const jade = makeTelemetryWeaponSummary({
      itemHash: 1004n,
      name: 'The Jade Rabbit',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Scout Rifle',
      tierType: 6,
    });
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        name: 'Ace Build',
        kinetic: ace,
        exoticArmor: {
          itemHash: 2001n,
          name: 'St0mp-EE5',
          bucketHash: 20886954n,
          tierType: 6,
        },
      }),
      'snap-b': makeTelemetrySnapshotSummary({
        id: 'snap-b',
        name: 'Jade Build',
        kinetic: jade,
        exoticArmor: {
          itemHash: 2002n,
          name: 'Wormhusk Crown',
          bucketHash: 3448274439n,
          tierType: 6,
        },
      }),
    };
    const matches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeCharacterMatch('2', 'Midtown', 14, 10, false, {
        snapshotId: 'snap-b',
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?kinetic=1001&exotic=2002',
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': ace, '1004': jade },
            hasWeaponTelemetry: true,
            totalCount: 2,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('No Matches in Selected Filter'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(
      screen.getByRole('region', { name: 'Filter by known gear' }),
    ).toBeInTheDocument();
  });

  it('keeps gear filter updates client-side without revalidating telemetry and applies draft selections in one navigation under a delayed parent loader', async () => {
    const user = userEvent.setup();
    const ace = makeTelemetryWeaponSummary({
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    });
    const matador = makeTelemetryWeaponSummary({
      itemHash: 1003n,
      name: 'Matador 64',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    });
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        name: 'Ace + Matador',
        kinetic: ace,
        energy: matador,
      }),
    };
    const telemetryMatches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
        weaponKills: { '1001': 10, '1003': 4 },
      }),
    ];

    vi.mocked(getCharacterTelemetry).mockResolvedValue(
      apiOk(
        makeCharacterTelemetry({
          matches: telemetryMatches,
          snapshots,
          weapons: { '1001': ace, '1003': matador },
          totalCount: 1,
          truncated: false,
        }),
      ),
    );

    const pendingResolvers: Array<() => void> = [];
    let parentLoads = 0;

    function MetricsRouteHarness() {
      const data = useLoaderData<typeof loader>();
      const params = useParams();
      return (
        <>
          <LocationSearchProbe />
          <CharacterMetrics
            {...makeCharacterMetricsProps(data, {
              id: params.id ?? 'user-1',
              characterId: params.characterId ?? 'char-1',
            })}
          />
        </>
      );
    }

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId',
          loader: async () => {
            parentLoads += 1;
            if (parentLoads > 1) {
              await new Promise<void>((resolve) => {
                pendingResolvers.push(resolve);
              });
            }
            return { ok: true };
          },
          Component: () => <Outlet />,
          HydrateFallback: () => null,
          children: [
            {
              path: 'metrics',
              loader: ({ params, request }) =>
                loader(
                  makeLoaderArgs({
                    params: {
                      id: params.id ?? 'user-1',
                      characterId: params.characterId ?? 'char-1',
                    },
                    request,
                  }),
                ),
              shouldRevalidate,
              Component: MetricsRouteHarness,
              HydrateFallback: () => null,
            },
          ],
        },
      ],
      { initialEntries: ['/profile/user-1/c/char-1/metrics'] },
    );

    render(<RouterProvider router={router} />);

    await screen.findByRole('heading', { name: 'Hunter Metrics' });
    expect(getCharacterTelemetry).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: /Ace of Spades/i }));

    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    await user.click(screen.getByRole('option', { name: /Matador 64/i }));
    expect(pendingResolvers).toHaveLength(0);
    await applyFilters(user);
    expect(pendingResolvers).toHaveLength(1);

    while (pendingResolvers.length > 0) {
      pendingResolvers.shift()?.();
    }

    await waitFor(() => {
      expect(screen.getByTestId('location-search')).toHaveTextContent(
        '?kinetic=1001&energy=1003',
      );
    });
    expect(getCharacterTelemetry).toHaveBeenCalledTimes(1);
  });

  it('shouldRevalidate skips query-only GET changes on the same character and revalidates on character switch or mutations', () => {
    const baseUrl = new URL('http://localhost/profile/u1/c/c1/metrics');
    const filteredUrl = new URL(
      'http://localhost/profile/u1/c/c1/metrics?kinetic=1001',
    );

    expect(
      shouldRevalidate({
        currentParams: { id: 'u1', characterId: 'c1' },
        nextParams: { id: 'u1', characterId: 'c1' },
        currentUrl: baseUrl,
        nextUrl: filteredUrl,
        defaultShouldRevalidate: true,
      }),
    ).toBe(false);

    expect(
      shouldRevalidate({
        currentParams: { id: 'u1', characterId: 'c1' },
        nextParams: { id: 'u1', characterId: 'c2' },
        currentUrl: baseUrl,
        nextUrl: new URL('http://localhost/profile/u1/c/c2/metrics'),
        defaultShouldRevalidate: false,
      }),
    ).toBe(true);

    expect(
      shouldRevalidate({
        currentParams: { id: 'u1', characterId: 'c1' },
        nextParams: { id: 'u1', characterId: 'c1' },
        currentUrl: baseUrl,
        nextUrl: filteredUrl,
        formMethod: 'POST',
        defaultShouldRevalidate: true,
      }),
    ).toBe(true);
  });

  it('shows anchor gear insight cards when filtered and updates URL params from pairing and pivot actions', async () => {
    const user = userEvent.setup();
    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const multimach: TelemetryWeaponSummary = {
      itemHash: 1004n,
      name: 'Multimach CCX',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Submachine Gun',
      tierType: 5,
    };
    const matador: TelemetryWeaponSummary = {
      itemHash: 2001n,
      name: 'Matador 64',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    };
    const beloved: TelemetryWeaponSummary = {
      itemHash: 2002n,
      name: 'Beloved',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Sniper Rifle',
      tierType: 5,
    };
    const stompees = {
      itemHash: 3001n,
      name: 'St0mp-EE5',
      bucketHash: 20886954n,
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
    };
    const wormhusk = {
      itemHash: 3002n,
      name: 'Wormhusk Crown',
      bucketHash: 3448274439n,
      itemTypeDisplayName: 'Helmet',
      tierType: 6,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-ace-matador-stomp': {
        id: 'snap-ace-matador-stomp',
        name: 'Ace Matador Stompees',
        isFocused: false,
        kinetic: ace,
        energy: matador,
        exoticArmor: stompees,
      },
      'snap-ace-beloved-worm': {
        id: 'snap-ace-beloved-worm',
        name: 'Ace Beloved Wormhusk',
        isFocused: false,
        kinetic: ace,
        energy: beloved,
        exoticArmor: wormhusk,
      },
      'snap-multimach-matador-stomp': {
        id: 'snap-multimach-matador-stomp',
        name: 'Multimach CQC',
        isFocused: false,
        kinetic: multimach,
        energy: matador,
        exoticArmor: stompees,
      },
    };

    const matches: TelemetryMatch[] = [
      // 5 strong Ace + Matador + St0mp-EE5 matches on Javelin-4
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`1${idx + 1}`, 'Javelin-4', 20, 10, idx < 4, {
          snapshotId: 'snap-ace-matador-stomp',
          weaponKills: { '1001': 12, '2001': 6 },
        }),
      ),
      // 5 weaker Ace + Beloved + Wormhusk matches on The Anomaly
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`2${idx + 1}`, 'The Anomaly', 8, 10, idx < 1, {
          snapshotId: 'snap-ace-beloved-worm',
          weaponKills: { '1001': 3, '2002': 3 },
        }),
      ),
      // 3 strong Multimach matches on The Anomaly to create map-fit pivot
      ...Array.from({ length: 3 }, (_, idx) =>
        makeCharacterMatch(`3${idx + 1}`, 'The Anomaly', 19, 10, true, {
          snapshotId: 'snap-multimach-matador-stomp',
          weaponKills: { '1004': 12, '2001': 5 },
        }),
      ),
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics']}>
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: {
              '1001': ace,
              '1004': multimach,
              '2001': matador,
              '2002': beloved,
            },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole('region', { name: /anchor gear insights/i }),
    ).not.toBeInTheDocument();

    // Filter by Kinetic: Ace of Spades
    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    const kineticList = screen.getByRole('listbox', { name: 'Kinetic' });
    await user.click(
      within(kineticList).getByRole('option', { name: /Ace of Spades/i }),
    );
    await applyFilters(user);

    const insightsRegion = screen.getByRole('region', {
      name: /anchor gear insights/i,
    });
    expect(
      within(insightsRegion).getByRole('heading', {
        name: /best pairing/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(insightsRegion).getByRole('heading', {
        name: /best exotic pairing/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(insightsRegion).getByRole('heading', {
        name: /map fit & pivot suggestions/i,
      }),
    ).toBeInTheDocument();

    // Clicking Focus pairing locks Energy = Matador 64 and hides Companion Pairing
    await user.click(
      within(insightsRegion).getByRole('button', { name: /focus pairing/i }),
    );
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1001&energy=2001',
    );
    expect(
      screen.queryByRole('heading', { name: /best pairing/i }),
    ).not.toBeInTheDocument();

    // Clear Energy, then click map pivot Multimach CCX to switch Kinetic filter
    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    const energyList = screen.getByRole('listbox', { name: 'Energy' });
    await user.click(
      within(energyList).getByRole('option', { name: /All Energy/i }),
    );
    const pivotButton = screen.getByRole('button', { name: /Multimach CCX/i });
    await user.click(pivotButton);
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1004',
    );
    // Switching to Multimach CCX (only 3 matches total) displays the explanatory notice
    expect(
      screen.getByRole('status', {
        name: /why anchor gear recommendations are hidden/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no recommendations unlocked for multimach ccx yet|multimach ccx is holding up well/i),
    ).toBeInTheDocument();
  });

  it('adjusts gear filter option counts and total count when the date range changes while preserving active selections', async () => {
    const user = userEvent.setup();
    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const rose: TelemetryWeaponSummary = {
      itemHash: 1005n,
      name: 'Rose',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
    };
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-ace': {
        id: 'snap-ace',
        name: 'Ace Build',
        isFocused: false,
        kinetic: ace,
      },
      'snap-rose': {
        id: 'snap-rose',
        name: 'Rose Build',
        isFocused: false,
        kinetic: rose,
      },
    };

    const now = new Date();
    const recentMatch: TelemetryMatch = {
      ...makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-ace',
      }),
      period: subHours(now, 12),
    };
    const oldAceMatch: TelemetryMatch = {
      ...makeCharacterMatch('2', 'Burnout', 15, 10, true, {
        snapshotId: 'snap-ace',
      }),
      period: subDays(now, 90),
    };
    const oldRoseMatch: TelemetryMatch = {
      ...makeCharacterMatch('3', 'Midtown', 12, 10, false, {
        snapshotId: 'snap-rose',
      }),
      period: subDays(now, 90),
    };

    render(
      <MemoryRouter
        initialEntries={['/profile/user-1/c/char-1/metrics?kinetic=1001']}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [recentMatch, oldAceMatch, oldRoseMatch],
            snapshots,
            weapons: { '1001': ace, '1005': rose },
            hasWeaponTelemetry: true,
            totalCount: 3,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    // All Time: 2 of 3 matches for Ace of Spades
    expect(screen.getByText('2 of 3 matches')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All Time' }));
    expect(
      screen.queryByRole('button', { name: 'Today' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Last 3 Hours' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '24 hours' }));
    expect(screen.getByText('1 of 1 match')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    const kineticList = screen.getByRole('listbox', { name: 'Kinetic' });
    expect(
      within(kineticList).getByRole('option', {
        name: /Ace of Spades.*1 match/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(kineticList).queryByRole('option', { name: /Rose/i }),
    ).not.toBeInTheDocument();
  });

  it('refreshes the active 24-hour cutoff without changing the URL', async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(new Date('2026-11-24T12:00:00Z'));
    const user = userEvent.setup();
    const matches = [
      makeTelemetryMatch({
        activityId: 'older',
        period: new Date('2026-11-23T14:00:00Z'),
        estimatedGameMode: 'trials',
      }),
      makeTelemetryMatch({
        activityId: 'newer',
        period: new Date('2026-11-24T10:00:00Z'),
        estimatedGameMode: 'trials',
      }),
    ];
    const search = '?time=one-day&mode=trials&view=all';

    render(
      <MemoryRouter
        initialEntries={[`/profile/user-1/c/char-1/metrics${search}`]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('2 Matches')).toBeInTheDocument();

    vi.setSystemTime(new Date('2026-11-24T18:00:00Z'));
    await user.click(screen.getByRole('button', { name: '24 hours' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: '24 hours',
      }),
    );

    expect(screen.getByText('1 Match')).toBeInTheDocument();
    expect(screen.getByTestId('location-search').textContent).toBe(search);
  });

  it('clears other gear filter facets when applying a single-gear map pivot from a multi-facet filter', async () => {
    const user = userEvent.setup();
    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const multimach: TelemetryWeaponSummary = {
      itemHash: 1004n,
      name: 'Multimach CCX',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Submachine Gun',
      tierType: 5,
    };
    const matador: TelemetryWeaponSummary = {
      itemHash: 2001n,
      name: 'Matador 64',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    };
    const stompees = {
      itemHash: 3001n,
      name: 'St0mp-EE5',
      bucketHash: 20886954n,
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
    };
    const wormhusk = {
      itemHash: 3002n,
      name: 'Wormhusk Crown',
      bucketHash: 3448274439n,
      itemTypeDisplayName: 'Helmet',
      tierType: 6,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-ace-stomp': {
        id: 'snap-ace-stomp',
        name: 'Ace Stompees',
        isFocused: false,
        kinetic: ace,
        energy: matador,
        exoticArmor: stompees,
      },
      'snap-multi-worm-a': {
        id: 'snap-multi-worm-a',
        name: 'Multimach A',
        isFocused: false,
        kinetic: multimach,
        energy: matador,
        exoticArmor: wormhusk,
      },
      'snap-multi-worm-b': {
        id: 'snap-multi-worm-b',
        name: 'Multimach B',
        isFocused: false,
        kinetic: multimach,
        energy: matador,
        exoticArmor: wormhusk,
      },
    };

    const matches: TelemetryMatch[] = [
      ...Array.from({ length: 3 }, (_, idx) =>
        makeCharacterMatch(`1${idx + 1}`, 'The Anomaly', 7, 10, false, {
          snapshotId: 'snap-ace-stomp',
        }),
      ),
      makeCharacterMatch('21', 'The Anomaly', 19, 10, true, {
        snapshotId: 'snap-multi-worm-a',
      }),
      makeCharacterMatch('22', 'The Anomaly', 18, 10, true, {
        snapshotId: 'snap-multi-worm-b',
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?kinetic=1001&exotic=3001',
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': ace, '1004': multimach, '2001': matador },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const pivotButton = screen.getByRole('button', { name: /Multimach CCX/i });
    await user.click(pivotButton);

    // Clears exotic=3001 so the user lands on Multimach CCX's actual 2 matches instead of 0
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1004',
    );
    expect(
      screen.queryByText('No Matches in Selected Filter'),
    ).not.toBeInTheDocument();
  });

  it('filters by weapon trait perk and renders Roll vs. Roll comparison with 3v3/6v6 and crit-rate insights synced to URL params', async () => {
    const user = userEvent.setup();
    const slideshot = {
      hash: 3161816588n,
      name: 'Slideshot',
      icon: '/perks/slideshot.png',
    };
    const killClip = {
      hash: 1015611457n,
      name: 'Kill Clip',
      icon: '/perks/kill-clip.png',
    };
    const precisionInstrument = {
      hash: 555281244n,
      name: 'Precision Instrument',
      icon: '/perks/pi.png',
    };
    const roseBase: TelemetryWeaponSummary = {
      itemHash: 882778888n,
      name: 'Rose',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-rose-kc': {
        id: 'snap-rose-kc',
        name: 'Rose KC',
        isFocused: false,
        kinetic: {
          ...roseBase,
          instanceId: 'inst-rose-1',
          traitPerks: [slideshot, killClip],
        },
      },
      'snap-rose-pi-original': {
        id: 'snap-rose-pi-original',
        name: 'Rose PI Pre-Merge',
        isFocused: false,
        kinetic: {
          ...roseBase,
          instanceId: 'inst-rose-1',
          traitPerks: [slideshot, precisionInstrument],
        },
      },
    };

    const matches: TelemetryMatch[] = [
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`kc-${idx + 1}`, 'Javelin-4', 18, 9, idx < 4, {
          snapshotId: 'snap-rose-kc',
          estimatedGameMode: idx < 3 ? 'quickplay' : 'trials',
          weaponKills: { '882778888': 10 },
          weaponPrecisionKills: { '882778888': 5 },
        }),
      ),
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`pi-${idx + 1}`, 'Burnout', 16, 8, idx < 3, {
          snapshotId: 'snap-rose-kc',
          originalSnapshotId: 'snap-rose-pi-original',
          estimatedGameMode: idx < 3 ? 'trials' : 'quickplay',
          weaponKills: { '882778888': 10 },
          weaponPrecisionKills: { '882778888': 8 },
        }),
      ),
    ];

    render(
      <MemoryRouter
        initialEntries={['/profile/user-1/c/char-1/metrics?kinetic=882778888']}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '882778888': roseBase },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    // Roll vs. Roll card appears for the 2 rolls (including pre-merge originalSnapshotId)
    expect(
      screen.getByRole('heading', { name: /roll vs\. roll/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Crit \(25\/50\)/i)).toBeInTheDocument();
    expect(screen.getByText('10 of 10 matches')).toBeInTheDocument();

    // Focus top roll directly from the Roll vs. Roll card -> syncs ?roll=... while keeping card interactive
    await user.click(screen.getByRole('button', { name: /focus top roll/i }));
    expect(screen.getByText('5 of 10 matches')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('roll=');
    expect(
      screen.getByRole('button', { name: 'Clear selected roll' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /roll vs\. roll/i }),
    ).toBeInTheDocument();

    // Dismiss selected roll chip -> restores all 10 matches
    await user.click(
      screen.getByRole('button', { name: 'Clear selected roll' }),
    );
    expect(screen.getByText('10 of 10 matches')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).not.toHaveTextContent(
      'roll=',
    );
  });

  it('keeps the ready Roll vs. Roll card interactive alongside the empty state when a focused roll has 0 matches in the selected mode', async () => {
    const user = userEvent.setup();
    const slideshot = {
      hash: 3161816588n,
      name: 'Slideshot',
      icon: '/perks/slideshot.png',
    };
    const killClip = {
      hash: 1015611457n,
      name: 'Kill Clip',
      icon: '/perks/kill-clip.png',
    };
    const precisionInstrument = {
      hash: 555281244n,
      name: 'Precision Instrument',
      icon: '/perks/pi.png',
    };
    const loneWolf = {
      hash: 3255172421n,
      name: 'Lone Wolf',
      icon: '/perks/lone-wolf.png',
    };
    const roseBase: TelemetryWeaponSummary = {
      itemHash: 882778888n,
      name: 'Rose',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-kc': {
        id: 'snap-kc',
        name: 'Rose KC (Quickplay only)',
        isFocused: false,
        kinetic: {
          ...roseBase,
          instanceId: 'inst-kc',
          traitPerks: [slideshot, killClip],
        },
      },
      'snap-pi': {
        id: 'snap-pi',
        name: 'Rose PI (Trials)',
        isFocused: false,
        kinetic: {
          ...roseBase,
          instanceId: 'inst-pi',
          traitPerks: [slideshot, precisionInstrument],
        },
      },
      'snap-lw': {
        id: 'snap-lw',
        name: 'Rose LW (Trials)',
        isFocused: false,
        kinetic: {
          ...roseBase,
          instanceId: 'inst-lw',
          traitPerks: [slideshot, loneWolf],
        },
      },
    };

    const matches: TelemetryMatch[] = [
      // Focused roll has Quickplay matches only (0 Trials matches)
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`qp-${idx + 1}`, 'Javelin-4', 18, 9, true, {
          snapshotId: 'snap-kc',
          estimatedGameMode: 'quickplay',
        }),
      ),
      // Two other rolls both qualify in Trials
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`pi-${idx + 1}`, 'Burnout', 17, 8, idx < 4, {
          snapshotId: 'snap-pi',
          estimatedGameMode: 'trials',
        }),
      ),
      ...Array.from({ length: 5 }, (_, idx) =>
        makeCharacterMatch(`lw-${idx + 1}`, 'Burnout', 12, 10, idx < 2, {
          snapshotId: 'snap-lw',
          estimatedGameMode: 'trials',
        }),
      ),
    ];

    const kcRollKey = '882778888:inst-kc:1015611457,3161816588';

    render(
      <MemoryRouter
        initialEntries={[
          `/profile/user-1/c/char-1/metrics?kinetic=882778888&roll=${encodeURIComponent(kcRollKey)}`,
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '882778888': roseBase },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    // Switch game mode to Trials -> focused Quickplay roll now has 0 matches,
    // while PI and LW rolls still qualify in Trials!
    await user.click(screen.getByRole('button', { name: 'Trials' }));

    expect(
      screen.getByText('No Matches in Selected Filter'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /roll vs\. roll/i }),
    ).toBeInTheDocument();

    // User can click straight into the top qualifying Trials roll from the card
    await user.click(screen.getByRole('button', { name: /focus top roll/i }));
    expect(
      screen.queryByText('No Matches in Selected Filter'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('5 of 10 matches')).toBeInTheDocument();
  });

  it('syncs time, game mode, gear, and map filters (including sort direction) to URL and copies the shareable link', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const ace = makeTelemetryWeaponSummary({
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    });
    const stompees: TelemetryExoticArmorSummary = {
      itemHash: 2001n,
      name: 'St0mp-EE5',
      bucketHash: 20886954n,
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
    };
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        name: 'Ace Stompees',
        kinetic: ace,
        exoticArmor: stompees,
      }),
    };

    const now = new Date();
    const matches: TelemetryMatch[] = [
      {
        ...makeCharacterMatch('1', 'Javelin-4', 20, 8, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: subDays(now, 1),
      },
      {
        ...makeCharacterMatch('2', 'Javelin-4', 18, 9, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: subDays(now, 2),
      },
      {
        ...makeCharacterMatch('3', 'Cirrus Plaza', 6, 12, false, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: subDays(now, 3),
      },
      {
        ...makeCharacterMatch('4', 'Cirrus Plaza', 7, 13, false, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: subDays(now, 4),
      },
      {
        ...makeCharacterMatch('5', 'Midtown', 14, 10, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'quickplay',
        }),
        period: subDays(now, 2),
      },
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics']}>
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': ace },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'All Time' }));
    await user.click(screen.getByRole('button', { name: 'This Month' }));
    await user.click(screen.getByRole('button', { name: /^Trials$/i }));

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: /Ace of Spades/i }));
    await user.click(screen.getByRole('button', { name: 'Filter by Armor' }));
    await user.click(screen.getByRole('option', { name: /St0mp-EE5/i }));
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?time=one-month&mode=trials',
    );
    await applyFilters(user);

    const table = screen.getByRole('table');
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );

    const desktopMapTabs = screen.getByRole('tablist', {
      name: 'Filter maps by performance signal',
    });
    await user.click(
      within(desktopMapTabs).getByRole('tab', { name: /Swap/i }),
    );

    await user.type(screen.getByLabelText('Search maps'), 'Cirrus');

    const params = new URLSearchParams(
      screen.getByTestId('location-search').textContent ?? '',
    );
    expect(params.get('time')).toBe('one-month');
    expect(params.get('mode')).toBe('trials');
    expect(params.get('kinetic')).toBe('1001');
    expect(params.get('exotic')).toBe('2001');
    expect(params.get('mapSort')).toBe('kd');
    expect(params.get('mapDir')).toBe('asc');
    expect(params.get('mapFilter')).toBe('swap');
    expect(params.get('mapSearch')).toBe('Cirrus');

    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(writeText).toHaveBeenCalledWith(
      'https://d2onetrick.com/profile/user-1/c/char-1/metrics?time=one-month&mode=trials&kinetic=1001&exotic=2001&mapFilter=swap&mapSort=kd&mapDir=asc&mapSearch=Cirrus',
    );
  });

  it('hydrates custom date range, game mode, gear, and map sort/filter/search params from a shared link', () => {
    const ace = makeTelemetryWeaponSummary({
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    });
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        name: 'Ace Build',
        kinetic: ace,
      }),
    };

    const matches: TelemetryMatch[] = [
      {
        ...makeCharacterMatch('1', 'Javelin-4', 20, 10, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: new Date('2026-10-02T12:00:00Z'),
      },
      {
        ...makeCharacterMatch('2', 'Javelin-4', 18, 10, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: new Date('2026-10-03T12:00:00Z'),
      },
      {
        ...makeCharacterMatch('3', 'Cirrus Plaza', 6, 12, false, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: new Date('2026-10-04T12:00:00Z'),
      },
      {
        ...makeCharacterMatch('4', 'Cirrus Plaza', 7, 13, false, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: new Date('2026-10-05T12:00:00Z'),
      },
      {
        ...makeCharacterMatch('5', 'Burnout', 25, 5, true, {
          snapshotId: 'snap-a',
          estimatedGameMode: 'trials',
        }),
        period: new Date('2026-09-01T12:00:00Z'),
      },
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?from=2026-10-01T00:00:00Z&to=2026-10-06T00:00:00Z&mode=trials&kinetic=1001&mapSort=kd&mapDir=asc',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': ace },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    // Out-of-range Burnout match is excluded by custom from/to URL params
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();

    // Table is sorted by K/D ascending: Cirrus Plaza (0.52) before Javelin-4 (1.90)
    const table = screen.getByRole('table');
    expect(
      within(table)
        .getByRole('button', { name: 'K/D (vs 1.0 Target)' })
        .closest('th'),
    ).toHaveAttribute('aria-sort', 'ascending');
    const rowMapNames = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent);
    expect(rowMapNames).toEqual(['Cirrus Plaza', 'Javelin-4']);
  });

  it('composes rapid consecutive map filter and sort updates under a delayed parent loader without dropping either update', async () => {
    const user = userEvent.setup();
    const telemetryMatches = [
      makeCharacterMatch('1', 'Javelin-4', 20, 8, true),
      makeCharacterMatch('2', 'Javelin-4', 18, 9, true),
      makeCharacterMatch('3', 'Cirrus Plaza', 6, 12, false),
      makeCharacterMatch('4', 'Cirrus Plaza', 7, 13, false),
    ];

    vi.mocked(getCharacterTelemetry).mockResolvedValue(
      apiOk(
        makeCharacterTelemetry({
          matches: telemetryMatches,
          snapshots: {},
          weapons: {},
          totalCount: telemetryMatches.length,
          truncated: false,
        }),
      ),
    );

    const pendingResolvers: Array<() => void> = [];
    let parentLoads = 0;

    function MetricsRouteHarness() {
      const data = useLoaderData<typeof loader>();
      const params = useParams();
      return (
        <>
          <LocationSearchProbe />
          <CharacterMetrics
            {...makeCharacterMetricsProps(data, {
              id: params.id ?? 'user-1',
              characterId: params.characterId ?? 'char-1',
            })}
          />
        </>
      );
    }

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId',
          loader: async () => {
            parentLoads += 1;
            if (parentLoads > 1) {
              await new Promise<void>((resolve) => {
                pendingResolvers.push(resolve);
              });
            }
            return { ok: true };
          },
          Component: () => <Outlet />,
          HydrateFallback: () => null,
          children: [
            {
              path: 'metrics',
              loader: ({ params, request }) =>
                loader(
                  makeLoaderArgs({
                    params: {
                      id: params.id ?? 'user-1',
                      characterId: params.characterId ?? 'char-1',
                    },
                    request,
                  }),
                ),
              shouldRevalidate,
              Component: MetricsRouteHarness,
              HydrateFallback: () => null,
            },
          ],
        },
      ],
      { initialEntries: ['/profile/user-1/c/char-1/metrics?view=all'] },
    );

    render(<RouterProvider router={router} />);
    await screen.findByRole('heading', { name: 'Hunter Metrics' });

    const desktopMapTabs = screen.getByRole('tablist', {
      name: 'Filter maps by performance signal',
    });
    await user.click(
      within(desktopMapTabs).getByRole('tab', { name: /Swap/i }),
    );
    const table = screen.getByRole('table');
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );
    await user.click(
      within(table).getByRole('button', { name: 'K/D (vs 1.0 Target)' }),
    );

    while (pendingResolvers.length > 0) {
      pendingResolvers.shift()?.();
    }

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId('location-search').textContent ?? '',
      );
      expect(params.get('mapFilter')).toBe('swap');
      expect(params.get('mapSort')).toBe('kd');
      expect(params.get('mapDir')).toBe('asc');
    });
  });

  it('copies a canonical share URL that omits unrecognized or invalid query params', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const matches = [makeCharacterMatch('1', 'Javelin-4', 20, 8, true)];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?mode=trials&bogus=1&mapDir=asc&kinetic=999999',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 1,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(writeText).toHaveBeenCalledWith(
      'https://d2onetrick.com/profile/user-1/c/char-1/metrics?mode=trials&mapDir=asc',
    );
  });

  it('filters the weapon frame breakdown to only the selected frame', async () => {
    const user = userEvent.setup();
    const aggressiveWeapon = makeTelemetryWeaponSummary({
      name: "Crimil's Dagger",
      itemHash: 1001n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 601n, name: 'Aggressive Frame' },
    });
    const adaptiveWeapon = makeTelemetryWeaponSummary({
      name: 'Rose',
      itemHash: 1002n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 602n, name: 'Adaptive Frame' },
    });
    const snapshots = {
      snapAggressive: makeTelemetrySnapshotSummary({
        kinetic: aggressiveWeapon,
      }),
      snapAdaptive: makeTelemetrySnapshotSummary({
        kinetic: adaptiveWeapon,
      }),
    };
    const matches = [
      makeTelemetryMatch({
        activityId: 'agg-1',
        snapshotId: 'snapAggressive',
        snapshotConfidence: 'high',
        won: true,
        kills: 15,
        deaths: 10,
      }),
      makeTelemetryMatch({
        activityId: 'agg-2',
        snapshotId: 'snapAggressive',
        snapshotConfidence: 'high',
        won: false,
        kills: 10,
        deaths: 10,
      }),
      makeTelemetryMatch({
        activityId: 'adp-1',
        snapshotId: 'snapAdaptive',
        snapshotConfidence: 'high',
        won: true,
        kills: 12,
        deaths: 6,
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': aggressiveWeapon, '1002': adaptiveWeapon },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const breakdown = screen.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    expect(
      within(breakdown).getByRole('button', { name: /Aggressive Frame/i }),
    ).toBeInTheDocument();
    expect(
      within(breakdown).queryByRole('button', { name: /Adaptive Frame/i }),
    ).not.toBeInTheDocument();
    expect(
      within(breakdown).getByRole('button', { name: /Back to Hand Cannon frames/i }),
    ).toBeInTheDocument();

    await user.click(
      within(breakdown).getByRole('button', { name: /Back to Hand Cannon frames/i }),
    );
    expect(
      within(breakdown).getByRole('button', { name: /Adaptive Frame/i }),
    ).toBeInTheDocument();
  });

  it('hides unrelated frames when the selected frame has no matches', () => {
    const adaptiveWeapon = makeTelemetryWeaponSummary({
      name: 'Rose',
      itemHash: 1002n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 602n, name: 'Adaptive Frame' },
    });
    const snapshots = {
      snapAdaptive: makeTelemetrySnapshotSummary({
        kinetic: adaptiveWeapon,
      }),
    };
    const matches = [
      makeTelemetryMatch({
        activityId: 'adp-1',
        snapshotId: 'snapAdaptive',
        snapshotConfidence: 'high',
        won: true,
        kills: 12,
        deaths: 6,
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?weaponType=Hand+Cannon&weaponFrame=Precision+Frame',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1002': adaptiveWeapon },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const breakdown = screen.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    expect(
      within(breakdown).getByRole('button', { name: /Adaptive Frame/i }),
    ).toBeInTheDocument();
  });

  it('hides View matching Loadouts when loadoutFiltersEnabled is false', () => {
    const match = makeTelemetryMatch({
      activityId: 'handoff-off-1',
      snapshotId: 'snap-1',
      snapshotConfidence: 'high',
    });

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics']}>
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [match],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            loadoutFiltersEnabled: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole('link', { name: 'View matching Loadouts' }),
    ).not.toBeInTheDocument();
  });

  it('links to matching Loadouts preserving mode, weapon, and exotic while dropping Metrics-only params and deprecated intrinsicFrame', () => {
    const rose = makeTelemetryWeaponSummary({
      name: 'Rose',
      itemHash: 1002n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 303032099n, name: 'Lightweight Frame' },
    });
    const stompees = {
      itemHash: 4001n,
      name: 'St0mp-EE5',
      icon: '/exotic.png',
    } as TelemetryExoticArmorSummary;
    const snapshots = {
      'snap-1': makeTelemetrySnapshotSummary({
        kinetic: rose,
        exoticArmor: stompees,
      }),
    };
    const matches = [
      makeTelemetryMatch({
        activityId: 'handoff-on-1',
        snapshotId: 'snap-1',
        snapshotConfidence: 'high',
        estimatedGameMode: 'trials',
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?mode=trials&time=one-week&mapFilter=strong&mapSort=kd&mapDir=asc&mapSearch=jav&kinetic=1002&exotic=4001&intrinsicFrame=303032099',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1002': rose },
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            loadoutFiltersEnabled: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'View matching Loadouts' });
    expect(link).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts?mode=trials&minimum=0&kinetic=1002&exotic=4001',
    );
  });

  it('exposes loadoutFiltersEnabled from the loader based on ENABLE_LOADOUT_FILTERS', async () => {
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(makeCharacterTelemetry({ matches: [] })),
    );
    vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'true');

    const enabledResult = await loader(
      makeLoaderArgs({
        request: new Request(
          'http://localhost/profile/user-1/c/char-1/metrics',
        ),
        params: DEFAULT_PARAMS,
      }),
    );
    expect(enabledResult.loadoutFiltersEnabled).toBe(true);

    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(makeCharacterTelemetry({ matches: [] })),
    );
    vi.stubEnv('ENABLE_LOADOUT_FILTERS', 'false');

    const disabledResult = await loader(
      makeLoaderArgs({
        request: new Request(
          'http://localhost/profile/user-1/c/char-1/metrics',
        ),
        params: DEFAULT_PARAMS,
      }),
    );
    expect(disabledResult.loadoutFiltersEnabled).toBe(false);
    vi.unstubAllEnvs();
  });

  it('preserves a handed-off exotic absent from telemetry, shows empty state, and keeps it on the return link', () => {
    const match = makeTelemetryMatch({
      activityId: 'handoff-unmatched-1',
      snapshotId: 'snap-1',
      snapshotConfidence: 'high',
      estimatedGameMode: 'trials',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?mode=trials&exotic=999888777',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [match],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            loadoutFiltersEnabled: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'No Matches in Selected Filter' }),
    ).toBeVisible();
    expect(screen.getByText('Armor 999888777')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'View matching Loadouts' }),
    ).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts?mode=trials&minimum=0&exotic=999888777',
    );
  });

  it('keeps View matching Loadouts available on the successful empty Metrics state while hiding Share', () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?mode=trials&exotic=999888777&kineticFrame=601',
        ]}
      >
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: true,
            totalCount: 0,
            truncated: false,
            loadoutFiltersEnabled: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'No Metrics Recorded Yet' }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'View matching Loadouts' }),
    ).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts?mode=trials&minimum=0&exotic=999888777&kineticFrame=601',
    );
    expect(
      screen.queryByRole('button', { name: 'Share' }),
    ).not.toBeInTheDocument();
  });

  it('keeps a removable chip for bookmarked kineticType when no weapon options exist for that slot', async () => {
    const user = userEvent.setup();
    const match = makeTelemetryMatch({
      activityId: 'unmatched-slot-type-1',
      snapshotId: 'snap-1',
      snapshotConfidence: 'high',
      estimatedGameMode: 'trials',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?mode=trials&kineticType=Sidearm',
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [match],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            loadoutFiltersEnabled: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const removeChip = screen.getByRole('button', {
      name: 'Remove Kinetic Sidearm',
    });
    expect(removeChip).toBeVisible();

    await user.click(removeChip);
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?mode=trials',
    );
    expect(screen.getByTestId('location-search')).not.toHaveTextContent(
      'kineticType=',
    );
  });

  it('recovers from an empty Step 1 time and game-mode window via Expand to All Time and Switch to All Modes', async () => {
    const user = userEvent.setup();
    const olderQuickplayMatch = makeTelemetryMatch({
      activityId: 'older-qp-1',
      period: subDays(new Date(), 45),
      estimatedGameMode: 'quickplay',
      snapshotId: 'snap-1',
      snapshotConfidence: 'high',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?time=one-week&mode=trials',
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches: [olderQuickplayMatch],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'No Matches in Selected Window' }),
    ).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Expand to All Time' }),
    );
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?mode=trials',
    );
    expect(
      screen.getByRole('heading', { name: 'No Matches in Selected Window' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Expand to All Time' }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Switch to All Modes' }),
    );
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(
      screen.queryByRole('heading', { name: 'No Matches in Selected Window' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Filter by known gear' }),
    ).toBeVisible();
  });

  it('navigates from a Step 1 weapon funnel gun into Step 2 and returns via the frame guns and Back to Launchpad actions', async () => {
    const user = userEvent.setup();
    const crimils = makeTelemetryWeaponSummary({
      name: "Crimil's Dagger",
      itemHash: 1001n,
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 601n, name: 'Aggressive Frame' },
      tierType: 5,
    });
    const snapshots = {
      'snap-1': makeTelemetrySnapshotSummary({
        id: 'snap-1',
        name: "Crimil's Build",
        kinetic: crimils,
      }),
    };
    const matches = [
      makeCharacterMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-1',
        weaponKills: { '1001': 12 },
      }),
    ];

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/metrics?weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
        ]}
      >
        <LocationSearchProbe />
        <CharacterMetrics
          {...makeCharacterMetricsProps({
            matches,
            snapshots,
            weapons: { '1001': crimils },
            hasWeaponTelemetry: true,
            totalCount: 1,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    const funnel = screen.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    await user.click(
      within(funnel).getByRole('button', { name: /Crimil's Dagger/i }),
    );

    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1001',
    );
    expect(
      screen.getByRole('button', { name: 'Aggressive Frame guns' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Back to Launchpad' }),
    ).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Aggressive Frame guns' }),
    );
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
    );

    const restoredFunnel = screen.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    await user.click(
      within(restoredFunnel).getByRole('button', { name: /Crimil's Dagger/i }),
    );
    await user.click(screen.getByRole('button', { name: 'Back to Launchpad' }));
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(
      screen.getByRole('region', { name: 'Filter by known gear' }),
    ).toBeVisible();
  });

  it('preserves the selected frame comparison slot when returning to Launchpad and re-entering Step 2', async () => {
    const user = userEvent.setup();
    const crimils = makeTelemetryWeaponSummary({
      name: "Crimil's Dagger",
      itemHash: 1001n,
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      intrinsicFrame: { hash: 601n, name: 'Aggressive Frame' },
      tierType: 5,
    });
    const inquisitor = makeTelemetryWeaponSummary({
      name: 'The Inquisitor',
      itemHash: 2001n,
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      intrinsicFrame: { hash: 701n, name: 'Pinpoint Slug Frame' },
      tierType: 5,
    });
    const snapshots = {
      'snap-1': makeTelemetrySnapshotSummary({
        id: 'snap-1',
        name: 'Dual Frame Build',
        kinetic: crimils,
        energy: inquisitor,
      }),
    };
    const matches = Array.from({ length: 4 }, (_, index) =>
      makeCharacterMatch(`${index + 1}`, 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-1',
      }),
    );

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/metrics',
          Component: () => (
            <>
              <LocationSearchProbe />
              <CharacterMetrics
                {...makeCharacterMetricsProps({
                  matches,
                  snapshots,
                  weapons: { '1001': crimils, '2001': inquisitor },
                  hasWeaponTelemetry: true,
                  totalCount: matches.length,
                  truncated: false,
                  error: undefined,
                })}
              />
            </>
          ),
        },
      ],
      {
        initialEntries: [
          '/profile/user-1/c/char-1/metrics?kineticFrame=601&energyFrame=701',
        ],
      },
    );

    render(<RouterProvider router={router} />);

    const slotGroup = screen.getByRole('group', {
      name: 'Frame comparison slot',
    });
    expect(
      within(slotGroup).getByRole('button', { name: 'Kinetic' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(slotGroup).getByRole('button', { name: 'Energy' }),
    ).toHaveAttribute('aria-pressed', 'false');

    await user.click(within(slotGroup).getByRole('button', { name: 'Energy' }));
    expect(
      within(slotGroup).getByRole('button', { name: 'Energy' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Back to Launchpad' }));
    expect(
      screen.getByRole('region', { name: 'Filter by known gear' }),
    ).toBeVisible();

    await act(async () => {
      await router.navigate(
        '/profile/user-1/c/char-1/metrics?kineticFrame=601&energyFrame=701',
      );
    });

    const restoredSlotGroup = await screen.findByRole('group', {
      name: 'Frame comparison slot',
    });
    expect(
      within(restoredSlotGroup).getByRole('button', { name: 'Energy' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
