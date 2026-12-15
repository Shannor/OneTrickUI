import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type GameMode,
  type TelemetryMatch,
  type TelemetrySnapshotSummary,
  type TelemetryWeaponSummary,
  getCharacterTelemetry,
} from '~/api';

import { CharacterMetrics, loader } from './character-metrics';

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
    expect(res.totalCount).toBe(614);
    expect(res.truncated).toBe(true);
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
});
