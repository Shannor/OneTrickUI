import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { subDays } from 'date-fns';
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
  type GameMode,
  type TelemetryMatch,
  type TelemetrySnapshotSummary,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';

import {
  CharacterMetrics,
  loader,
  shouldRevalidate,
} from './character-metrics';

function LocationSearchProbe() {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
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

function makeTelemetryMatch(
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
  },
): TelemetryMatch {
  return {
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
  };
}

describe('character-metrics route loader and component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOptionalProfileData.mockReturnValue({
      type: 'owner',
      profile: {
        id: 'user-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'char-1', class: 'Hunter' }],
      },
    });
  });

  it('fetches character telemetry in a single request and returns matches, snapshots, totalCount, and truncated', async () => {
    const matches = [
      makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeTelemetryMatch('2', 'Burnout', 16, 10, true),
    ];

    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce({
      data: {
        matches,
        snapshots: {
          'snap-a': { id: 'snap-a', name: 'Prismatic Hand Cannon' },
        },
        weapons: {
          '1001': {
            itemHash: 1001n,
            name: 'Ace of Spades',
            itemTypeDisplayName: 'Hand Cannon',
            tierType: 6,
          },
        },
        totalCount: 614,
        truncated: true,
      },
      error: undefined,
    } as any);

    const res = await loader({
      params: { id: 'user-1', characterId: 'char-1' },
      context: new Map(),
      request: new Request('http://localhost/profile/user-1/c/char-1/metrics'),
    } as any);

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
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce({
      data: {
        matches: [makeTelemetryMatch('1', 'Javelin-4', 8, 4, true)],
        snapshots: {},
        weapons: {},
        totalCount: 1,
        truncated: false,
      },
      error: undefined,
    } as any);

    const enriched = await loader({
      params: { id: 'user-1', characterId: 'char-1' },
      context: new Map(),
      request: new Request('http://localhost/profile/user-1/c/char-1/metrics'),
    } as any);
    expect(enriched.hasWeaponTelemetry).toBe(true);

    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce({
      data: {
        matches: [makeTelemetryMatch('1', 'Javelin-4', 8, 4, true)],
        snapshots: {},
        totalCount: 1,
        truncated: false,
      },
      error: undefined,
    } as any);

    const legacy = await loader({
      params: { id: 'user-1', characterId: 'char-1' },
      context: new Map(),
      request: new Request('http://localhost/profile/user-1/c/char-1/metrics'),
    } as any);
    expect(legacy.hasWeaponTelemetry).toBe(false);
  });

  it('returns error state when getCharacterTelemetry fails', async () => {
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'Internal Server Error' },
    } as any);

    const res = await loader({
      params: { id: 'user-1', characterId: 'char-1' },
      context: new Map(),
      request: new Request('http://localhost/profile/user-1/c/char-1/metrics'),
    } as any);

    expect(res.error).toBe('Failed to load character metrics');
    expect(res.matches).toEqual([]);
    expect(res.totalCount).toBe(0);
    expect(res.truncated).toBe(false);
  });

  it('returns error state when getCharacterTelemetry rejects with a network error', async () => {
    vi.mocked(getCharacterTelemetry).mockRejectedValueOnce(
      new Error('connect ECONNREFUSED'),
    );

    const res = await loader({
      params: { id: 'user-1', characterId: 'char-1' },
      context: new Map(),
      request: new Request('http://localhost/profile/user-1/c/char-1/metrics'),
    } as any);

    expect(res.error).toBe('Failed to load character metrics');
    expect(res.matches).toEqual([]);
    expect(res.snapshots).toEqual({});
    expect(res.totalCount).toBe(0);
    expect(res.truncated).toBe(false);
  });

  it('renders CharacterMetrics trend panel, all-loadout map telemetry, unmatched matches, and truncation notice', () => {
    const matches = [
      makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeTelemetryMatch('2', 'Javelin-4', 16, 8, true, {
        snapshotId: 'snap-a',
      }),
      makeTelemetryMatch('3', 'Cirrus Plaza', 6, 14, false, {
        snapshotId: 'snap-b',
      }),
      makeTelemetryMatch('4', 'Cirrus Plaza', 7, 13, false),
    ];

    render(
      <MemoryRouter>
        <CharacterMetrics
          loaderData={{
            matches,
            snapshots: {
              'snap-a': { id: 'snap-a', name: 'Prismatic HC' },
              'snap-b': { id: 'snap-b', name: 'Void SMG' },
            },
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 614,
            truncated: true,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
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
      screen.getAllByRole('link', { name: /Prismatic HC/i }).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Cirrus Plaza').length).toBeGreaterThan(0);
  });

  it('omits truncation notice when history is not truncated and filters client-side by estimatedGameMode', async () => {
    const user = userEvent.setup();
    const matches = [
      makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
        estimatedGameMode: 'trials',
      }),
      makeTelemetryMatch('2', 'Midtown', 20, 10, true, {
        snapshotId: 'snap-a',
        estimatedGameMode: 'quickplay',
      }),
    ];

    render(
      <MemoryRouter>
        <CharacterMetrics
          loaderData={{
            matches,
            snapshots: {
              'snap-a': { id: 'snap-a', name: 'Prismatic HC' },
            },
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 2,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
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
          loaderData={{
            matches: [],
            snapshots: {},
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 0,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No Metrics Recorded Yet')).toBeInTheDocument();
  });

  it('filters by Kinetic, Energy, and pre-merge Exotic Armor with cross-facet narrowing, URL sync, and Metrics Kills weapon kill share', async () => {
    const user = userEvent.setup();

    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      icon: '/img/ace.png',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const compact: TelemetryWeaponSummary = {
      itemHash: 1002n,
      name: 'Compact Defender',
      icon: '/img/compact.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Sidearm',
      tierType: 5,
    };
    const matador: TelemetryWeaponSummary = {
      itemHash: 1003n,
      name: 'Matador 64',
      icon: '/img/matador.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    };
    const jade: TelemetryWeaponSummary = {
      itemHash: 1004n,
      name: 'The Jade Rabbit',
      icon: '/img/jade.png',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Scout Rifle',
      tierType: 6,
    };
    const iceBreaker: TelemetryWeaponSummary = {
      itemHash: 1005n,
      name: 'Ice Breaker',
      icon: '/img/icebreaker.png',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Sniper Rifle',
      tierType: 6,
    };

    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-merged': {
        id: 'snap-merged',
        name: 'Ace + Compact',
        kinetic: ace,
        energy: compact,
        exoticArmor: {
          itemHash: 2001n,
          name: 'St0mp-EE5',
          icon: '/img/stompees.png',
          bucketHash: 20886954n,
          itemTypeDisplayName: 'Leg Armor',
          tierType: 6,
        },
      },
      'snap-premerge': {
        id: 'snap-premerge',
        name: 'Ace + Compact (Wormhusk)',
        kinetic: ace,
        energy: compact,
        exoticArmor: {
          itemHash: 2002n,
          name: 'Wormhusk Crown',
          icon: '/img/wormhusk.png',
          bucketHash: 3448274439n,
          itemTypeDisplayName: 'Helmet',
          tierType: 6,
        },
      },
      'snap-ace-icebreaker': {
        id: 'snap-ace-icebreaker',
        name: 'Ace + Ice Breaker',
        kinetic: ace,
        energy: iceBreaker,
        exoticArmor: {
          itemHash: 2001n,
          name: 'St0mp-EE5',
          icon: '/img/stompees.png',
          bucketHash: 20886954n,
          itemTypeDisplayName: 'Leg Armor',
          tierType: 6,
        },
      },
      'snap-scout': {
        id: 'snap-scout',
        name: 'Jade + Matador',
        kinetic: jade,
        energy: matador,
        exoticArmor: {
          itemHash: 2001n,
          name: 'St0mp-EE5',
          icon: '/img/stompees.png',
          bucketHash: 20886954n,
          itemTypeDisplayName: 'Leg Armor',
          tierType: 6,
        },
      },
    };

    const weapons: Record<string, TelemetryWeaponSummary> = {
      '1001': ace,
      '1002': compact,
      '1003': matador,
      '1004': jade,
      '1005': iceBreaker,
    };

    const matches: TelemetryMatch[] = [
      makeTelemetryMatch('1', 'Javelin-4', 20, 10, true, {
        snapshotId: 'snap-merged',
        originalSnapshotId: 'snap-premerge',
        weaponKills: { '1001': 12, '1002': 4 },
      }),
      // Matador 64 equipped with 0 kills (Had It Equipped rule)
      makeTelemetryMatch('2', 'Eternity', 10, 10, false, {
        snapshotId: 'snap-scout',
        weaponKills: { '1004': 7 },
      }),
      // Un-snapshotted match included via weaponKills fallback
      makeTelemetryMatch('3', 'Burnout', 10, 5, true, {
        weaponKills: { '1002': 6 },
      }),
      // Ace paired with Ice Breaker to verify Kinetic + different Energy pairings
      makeTelemetryMatch('4', 'Midtown', 15, 7, true, {
        snapshotId: 'snap-ace-icebreaker',
        weaponKills: { '1001': 9, '1005': 4 },
      }),
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics']}>
        <LocationSearchProbe />
        <CharacterMetrics
          loaderData={{
            matches,
            snapshots,
            weapons,
            hasWeaponTelemetry: true,
            totalCount: 4,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    // Filter by Energy Type: Shotgun -> includes Eternity match where Matador 64 had 0 kills
    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    await user.click(screen.getByRole('button', { name: /Types \(/i }));
    await user.click(screen.getByRole('option', { name: /Shotgun/i }));

    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?energyType=Shotgun',
    );
    expect(screen.getAllByText('Eternity').length).toBeGreaterThan(0);
    expect(screen.queryByText('Javelin-4')).not.toBeInTheDocument();
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();

    // Open Metrics Kills weapon kill-share popover on the filtered slice
    const totalsStrip = screen.getByLabelText('Combat totals');
    await user.click(
      within(totalsStrip).getByRole('button', {
        name: /weapon kill breakdown/i,
      }),
    );
    const dialog = within(
      screen.getByRole('dialog', { name: 'Weapon kill breakdown' }),
    );
    expect(dialog.getByText('The Jade Rabbit')).toHaveClass(
      'font-sans',
      'text-yellow-700',
    );
    expect(dialog.getByText('7 of 10 kills (70%)')).toBeInTheDocument();
    expect(dialog.getByText('Abilities / Other')).toBeInTheDocument();
    expect(dialog.getByText('3 of 10 kills (30%)')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Clear gear/i }));

    // Pick Kinetic: Ace of Spades -> Energy narrows to Compact Defender & Ice Breaker (not Matador 64)
    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: /Ace of Spades/i }));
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

    // Exotic Armor dropdown is narrowed to only Wormhusk Crown (via originalSnapshotId on snap-merged)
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
    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const jade: TelemetryWeaponSummary = {
      itemHash: 1004n,
      name: 'The Jade Rabbit',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Scout Rifle',
      tierType: 6,
    };
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': {
        id: 'snap-a',
        name: 'Ace Build',
        kinetic: ace,
        exoticArmor: {
          itemHash: 2001n,
          name: 'St0mp-EE5',
          bucketHash: 20886954n,
          tierType: 6,
        },
      },
      'snap-b': {
        id: 'snap-b',
        name: 'Jade Build',
        kinetic: jade,
        exoticArmor: {
          itemHash: 2002n,
          name: 'Wormhusk Crown',
          bucketHash: 3448274439n,
          tierType: 6,
        },
      },
    };
    const matches = [
      makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
      }),
      makeTelemetryMatch('2', 'Midtown', 14, 10, false, {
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
          loaderData={{
            matches,
            snapshots,
            weapons: { '1001': ace, '1004': jade },
            hasWeaponTelemetry: true,
            totalCount: 2,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('No Matches in Selected Filter'),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Clear gear filters' }),
    );
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Midtown').length).toBeGreaterThan(0);
  });

  it('keeps gear filter updates client-side without revalidating telemetry and composes rapid selections under a delayed parent loader', async () => {
    const user = userEvent.setup();
    const ace: TelemetryWeaponSummary = {
      itemHash: 1001n,
      name: 'Ace of Spades',
      bucketHash: 1498876634n,
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 6,
    };
    const matador: TelemetryWeaponSummary = {
      itemHash: 1003n,
      name: 'Matador 64',
      bucketHash: 2465295065n,
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    };
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': {
        id: 'snap-a',
        name: 'Ace + Matador',
        kinetic: ace,
        energy: matador,
      },
    };
    const telemetryMatches = [
      makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-a',
        weaponKills: { '1001': 10, '1003': 4 },
      }),
    ];

    vi.mocked(getCharacterTelemetry).mockResolvedValue({
      data: {
        matches: telemetryMatches,
        snapshots,
        weapons: { '1001': ace, '1003': matador },
        totalCount: 1,
        truncated: false,
      },
      error: undefined,
    } as any);

    const pendingResolvers: Array<() => void> = [];
    let parentLoads = 0;

    function MetricsRouteHarness() {
      const data = useLoaderData<typeof loader>();
      const params = useParams();
      return (
        <>
          <LocationSearchProbe />
          <CharacterMetrics
            loaderData={data}
            params={{
              id: params.id ?? 'user-1',
              characterId: params.characterId ?? 'char-1',
            }}
            matches={[] as any}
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
                loader({
                  params: {
                    id: params.id ?? 'user-1',
                    characterId: params.characterId ?? 'char-1',
                  },
                  request,
                  context: new Map(),
                } as any),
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

    // Trigger Kinetic selection -> parent loader delays commit
    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    await user.click(screen.getByRole('option', { name: /Ace of Spades/i }));
    expect(pendingResolvers.length).toBe(1);

    // Before the first navigation commits, trigger Energy selection as well
    await user.click(screen.getByRole('button', { name: 'Filter by Energy' }));
    await user.click(screen.getByRole('option', { name: /Matador 64/i }));
    expect(pendingResolvers.length).toBe(2);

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
      } as any),
    ).toBe(false);

    expect(
      shouldRevalidate({
        currentParams: { id: 'u1', characterId: 'c1' },
        nextParams: { id: 'u1', characterId: 'c2' },
        currentUrl: baseUrl,
        nextUrl: new URL('http://localhost/profile/u1/c/c2/metrics'),
        defaultShouldRevalidate: false,
      } as any),
    ).toBe(true);

    expect(
      shouldRevalidate({
        currentParams: { id: 'u1', characterId: 'c1' },
        nextParams: { id: 'u1', characterId: 'c1' },
        currentUrl: baseUrl,
        nextUrl: filteredUrl,
        formMethod: 'POST',
        defaultShouldRevalidate: true,
      } as any),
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
        kinetic: ace,
        energy: matador,
        exoticArmor: stompees,
      },
      'snap-ace-beloved-worm': {
        id: 'snap-ace-beloved-worm',
        name: 'Ace Beloved Wormhusk',
        kinetic: ace,
        energy: beloved,
        exoticArmor: wormhusk,
      },
      'snap-multimach-matador-stomp': {
        id: 'snap-multimach-matador-stomp',
        name: 'Multimach CQC',
        kinetic: multimach,
        energy: matador,
        exoticArmor: stompees,
      },
    };

    const matches: TelemetryMatch[] = [
      // 5 strong Ace + Matador + St0mp-EE5 matches on Javelin-4
      ...Array.from({ length: 5 }, (_, idx) =>
        makeTelemetryMatch(`1${idx + 1}`, 'Javelin-4', 20, 10, idx < 4, {
          snapshotId: 'snap-ace-matador-stomp',
          weaponKills: { '1001': 12, '2001': 6 },
        }),
      ),
      // 5 weaker Ace + Beloved + Wormhusk matches on The Anomaly
      ...Array.from({ length: 5 }, (_, idx) =>
        makeTelemetryMatch(`2${idx + 1}`, 'The Anomaly', 8, 10, idx < 1, {
          snapshotId: 'snap-ace-beloved-worm',
          weaponKills: { '1001': 3, '2002': 3 },
        }),
      ),
      // 3 strong Multimach matches on The Anomaly to create map-fit pivot
      ...Array.from({ length: 3 }, (_, idx) =>
        makeTelemetryMatch(`3${idx + 1}`, 'The Anomaly', 19, 10, true, {
          snapshotId: 'snap-multimach-matador-stomp',
          weaponKills: { '1004': 12, '2001': 5 },
        }),
      ),
    ];

    render(
      <MemoryRouter initialEntries={['/profile/user-1/c/char-1/metrics']}>
        <LocationSearchProbe />
        <CharacterMetrics
          loaderData={{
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
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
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
      screen.getByText(/no recommendations unlocked for multimach ccx yet/i),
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
      'snap-ace': { id: 'snap-ace', name: 'Ace Build', kinetic: ace },
      'snap-rose': { id: 'snap-rose', name: 'Rose Build', kinetic: rose },
    };

    const now = new Date();
    const recentMatch: TelemetryMatch = {
      ...makeTelemetryMatch('1', 'Javelin-4', 18, 9, true, {
        snapshotId: 'snap-ace',
      }),
      period: subDays(now, 2),
    };
    const oldAceMatch: TelemetryMatch = {
      ...makeTelemetryMatch('2', 'Burnout', 15, 10, true, {
        snapshotId: 'snap-ace',
      }),
      period: subDays(now, 90),
    };
    const oldRoseMatch: TelemetryMatch = {
      ...makeTelemetryMatch('3', 'Midtown', 12, 10, false, {
        snapshotId: 'snap-rose',
      }),
      period: subDays(now, 90),
    };

    render(
      <MemoryRouter
        initialEntries={['/profile/user-1/c/char-1/metrics?kinetic=1001']}
      >
        <CharacterMetrics
          loaderData={{
            matches: [recentMatch, oldAceMatch, oldRoseMatch],
            snapshots,
            weapons: { '1001': ace, '1005': rose },
            hasWeaponTelemetry: true,
            totalCount: 3,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    // All Time: 2 of 3 matches for Ace of Spades
    expect(screen.getByText('2 of 3 matches')).toBeInTheDocument();

    // Narrow to This Month: only 1 match total in window (Ace of Spades: 1 match, Rose absent)
    await user.click(screen.getByRole('button', { name: /all time/i }));
    await user.click(screen.getByRole('button', { name: 'This Month' }));

    expect(screen.getByText('1 of 1 match')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filter by Kinetic' }));
    const kineticList = screen.getByRole('listbox', { name: 'Kinetic' });
    expect(
      within(kineticList).getByRole('option', { name: /Ace of Spades.*1 match/i }),
    ).toBeInTheDocument();
    expect(
      within(kineticList).queryByRole('option', { name: /Rose/i }),
    ).not.toBeInTheDocument();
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
        kinetic: ace,
        energy: matador,
        exoticArmor: stompees,
      },
      'snap-multi-worm-a': {
        id: 'snap-multi-worm-a',
        name: 'Multimach A',
        kinetic: multimach,
        energy: matador,
        exoticArmor: wormhusk,
      },
      'snap-multi-worm-b': {
        id: 'snap-multi-worm-b',
        name: 'Multimach B',
        kinetic: multimach,
        energy: matador,
        exoticArmor: wormhusk,
      },
    };

    const matches: TelemetryMatch[] = [
      ...Array.from({ length: 3 }, (_, idx) =>
        makeTelemetryMatch(`1${idx + 1}`, 'The Anomaly', 7, 10, false, {
          snapshotId: 'snap-ace-stomp',
        }),
      ),
      makeTelemetryMatch('21', 'The Anomaly', 19, 10, true, {
        snapshotId: 'snap-multi-worm-a',
      }),
      makeTelemetryMatch('22', 'The Anomaly', 18, 10, true, {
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
          loaderData={{
            matches,
            snapshots,
            weapons: { '1001': ace, '1004': multimach, '2001': matador },
            hasWeaponTelemetry: true,
            totalCount: matches.length,
            truncated: false,
            error: undefined,
          }}
          params={{ id: 'user-1', characterId: 'char-1' }}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    const pivotButton = screen.getByRole('button', { name: /Multimach CCX/i });
    await user.click(pivotButton);

    // Clears exotic=3001 so the user lands on Multimach CCX's actual 2 matches instead of 0
    expect(screen.getByTestId('location-search')).toHaveTextContent(
      '?kinetic=1004',
    );
    expect(screen.queryByText('No Matches in Selected Filter')).not.toBeInTheDocument();
  });
});
