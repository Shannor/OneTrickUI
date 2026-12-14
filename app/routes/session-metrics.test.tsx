import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLoadout } from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';
import {
  makeSessionCompanion,
  makeSessionMatch,
} from '~/test/session-fixtures';

import { SessionMetrics } from './session-metrics';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

const mockUseSessionData = vi.fn();
const mockUseOptionalProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useSessionData: () => mockUseSessionData(),
  useOptionalProfileData: () => mockUseOptionalProfileData(),
}));

function makeMetricsMatch(
  id: string,
  location: string,
  kills: number,
  deaths: number,
  withTragic: boolean,
  withNova: boolean,
) {
  const companions = [];
  if (withTragic) companions.push(makeSessionCompanion('char-tragic'));
  if (withNova) companions.push(makeSessionCompanion('char-nova'));
  return makeSessionMatch({
    id,
    activityId: `act-${id}`,
    location,
    kills,
    deaths,
    assists: 2,
    snapshotId: 'snap-1',
    confidenceLevel: 'high',
    companions,
  });
}

describe('SessionMetrics route component', () => {
  const mockLoadout: SessionLoadout = {
    id: 'snap-1',
    name: 'Trials Solar Hunter',
    characterId: 'char-1',
    weapons: [],
    stats: [],
  };

  const mockMatches = [
    makeSessionMatch({
      id: 'agg-1',
      location: 'Endless Vale',
      kills: 16,
      deaths: 7,
      snapshotId: 'snap-1',
      confidenceLevel: 'high',
    }),
    makeSessionMatch({
      id: 'agg-2',
      location: 'Endless Vale',
      kills: 14,
      deaths: 6,
      snapshotId: 'snap-1',
      confidenceLevel: 'high',
    }),
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOptionalProfileData.mockReturnValue({
      profile: { id: 'user-1', displayName: 'Zone 6 Weegee' },
    });
  });

  it('renders overall Session Map Telemetry with top build and per-loadout MapTelemetryPanel', () => {
    mockUseSessionData.mockReturnValue({
      session: { id: 'sess-1', name: 'Flawless Card' },
      matches: mockMatches,
      loadouts: { 'snap-1': mockLoadout },
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
    });

    render(
      <MemoryRouter>
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Session Metrics')).toBeInTheDocument();
    expect(screen.getByText('Session Map Telemetry')).toBeInTheDocument();
    expect(screen.getByText('Loadout Map Telemetry')).toBeInTheDocument();
    expect(
      screen.queryByText(/hover or tap a weapon icon/i),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('Endless Vale').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Trials Solar Hunter').length).toBeGreaterThan(
      0,
    );
    for (const link of screen.getAllByRole('link', {
      name: /Trials Solar Hunter/,
    })) {
      expect(link).toHaveAttribute(
        'href',
        '/profile/user-1/c/char-1/loadouts/snap-1?sessionId=sess-1',
      );
    }
  });

  it('calculates Overall and By Loadout kill share from matches that pass both filters', async () => {
    mockUseSessionData.mockReturnValue({
      session: { id: 'sess-1' },
      loadouts: { 'snap-1': mockLoadout },
      weaponMetadata: { '125': { name: 'Rose', tierType: 5 } },
      matches: [
        makeSessionMatch({
          mode: 'Control',
          kills: 20,
          snapshotId: 'snap-1',
          confidenceLevel: 'high',
          weaponKills: { '125': 10 },
          precisionKills: { '125': 6 },
        }),
        makeSessionMatch({
          mode: 'Control',
          kills: 7,
          snapshotId: 'snap-2',
          confidenceLevel: 'high',
        }),
        makeSessionMatch({
          mode: 'Clash',
          kills: 15,
          snapshotId: 'snap-1',
          confidenceLevel: 'high',
        }),
      ],
    });
    render(
      <MemoryRouter
        initialEntries={['/session/metrics?mode=Control&loadout=snap-1']}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    const triggers = screen.getAllByRole('button', {
      name: /20.*weapon kill breakdown/i,
    });
    expect(triggers).toHaveLength(2);
    const user = userEvent.setup();
    for (const trigger of triggers) {
      await user.click(trigger);
      const dialog = within(screen.getByRole('dialog'));
      expect(dialog.getByText('Rose')).toBeInTheDocument();
      expect(dialog.getByText('60% crit')).toBeInTheDocument();
      expect(dialog.getAllByText('10 of 20 kills (50%)')).toHaveLength(2);
      await user.keyboard('{Escape}');
    }
  });

  it('shows the equipped item’s filtered kill share and crit rate in its icon tooltip', async () => {
    const weaponDefaults = {
      tierType: 5,
      isEnhanced: false,
      catalystState: 'none' as const,
      sockets: [],
    };
    const loadout: SessionLoadout = {
      ...mockLoadout,
      weapons: [
        {
          ...weaponDefaults,
          itemHash: 125n,
          bucketHash: 1n,
          instanceId: 'rose',
          name: 'Rose',
          icon: '/rose.jpg',
        },
        {
          ...weaponDefaults,
          itemHash: 127n,
          bucketHash: 2n,
          instanceId: 'beloved',
          name: 'Beloved',
          icon: '/beloved.jpg',
        },
        {
          ...weaponDefaults,
          itemHash: 128n,
          bucketHash: 3n,
          instanceId: 'edge',
          name: 'Edge Transit',
          icon: '/edge.jpg',
        },
      ],
    };
    mockUseSessionData.mockReturnValue({
      session: { id: 'sess-1' },
      loadouts: { 'snap-1': loadout },
      weaponMetadata: {
        '125': { name: 'Rose', tierType: 5 },
        '126': { name: 'Rose', tierType: 5 },
        '127': { name: 'Beloved', tierType: 5 },
      },
      matches: [
        makeSessionMatch({
          mode: 'Control',
          kills: 20,
          snapshotId: 'snap-1',
          confidenceLevel: 'high',
          weaponKills: { '125': 6, '126': 10, '127': 2 },
          precisionKills: { '125': 3 },
        }),
        makeSessionMatch({
          mode: 'Clash',
          kills: 15,
          snapshotId: 'snap-1',
          confidenceLevel: 'high',
          weaponKills: { '125': 12 },
        }),
      ],
    });
    render(
      <TooltipProvider>
        <MemoryRouter initialEntries={['/session/metrics?mode=Control']}>
          <SessionMetrics
            params={{
              id: 'user-1',
              characterId: 'char-1',
              sessionId: 'sess-1',
            }}
            loaderData={undefined}
            matches={[] as any}
          />
        </MemoryRouter>
      </TooltipProvider>,
    );

    expect(
      screen.getByText('Hover or tap a weapon icon for kill stats.'),
    ).toBeVisible();
    const user = userEvent.setup();
    for (const [name, share, crit] of [
      ['Rose', '6 of 20 kills (30%)', '50% crit'],
      ['Beloved', '2 of 20 kills (10%)', '0% crit'],
      ['Edge Transit', '0 of 20 kills (0%)'],
    ]) {
      const icon = screen.getByRole('button', { name: `${name} kill stats` });
      expect(icon.querySelector('svg.lucide-info')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      await user.click(icon);
      const tooltip = within(screen.getByRole('tooltip'));
      expect(tooltip.getByText(share)).toBeInTheDocument();
      if (crit) {
        expect(tooltip.getByText(crit)).toBeInTheDocument();
      } else {
        expect(tooltip.queryByText(/% crit/)).not.toBeInTheDocument();
      }
      await user.keyboard('{Escape}');
    }
  });

  it('counts matches with performance and a valid time even when no loadout was found', () => {
    mockUseSessionData.mockReturnValue({
      session: { id: 'sess-1' },
      matches: [
        makeSessionMatch({ id: 'valid', kills: 24, deaths: 0, assists: 6 }),
        makeSessionMatch({ id: 'invalid', period: new Date(NaN), kills: 100 }),
        makeSessionMatch({
          id: 'unprocessed',
          hasPerformance: false,
          kills: 100,
        }),
      ],
      loadouts: {},
    });

    render(
      <MemoryRouter>
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('24.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('30.00').length).toBeGreaterThan(0);
    expect(screen.queryByText('By Loadout')).not.toBeInTheDocument();
  });

  it('renders Empty state when session has no matches', () => {
    mockUseSessionData.mockReturnValue({
      session: { id: 'sess-1', name: 'Empty Session' },
      matches: [],
      loadouts: {},
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
    });

    render(
      <MemoryRouter>
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Get in the Crucible!')).toBeInTheDocument();
  });

  it('filters metrics and map telemetry using AND semantics across selected teammates', () => {
    mockUseSessionData.mockReturnValue({
      session: {
        id: 'sess-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Trio Card',
        summary: {
          totalMatches: 3,
          companions: [
            {
              userId: 'user-tragic',
              displayName: 'Tragic',
              sharedMatches: 2,
              wins: 2,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-tragic',
                  characterId: 'char-tragic',
                  class: 'Titan',
                  sharedMatches: 2,
                },
              ],
            },
            {
              userId: 'user-nova',
              displayName: 'Nova',
              sharedMatches: 2,
              wins: 2,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-nova',
                  characterId: 'char-nova',
                  class: 'Warlock',
                  sharedMatches: 2,
                },
              ],
            },
          ],
        },
      },
      matches: [
        makeMetricsMatch('1', 'Javelin-4', 20, 5, true, true),
        makeMetricsMatch('2', 'Burnout', 10, 10, true, false),
        makeMetricsMatch('3', 'Cauldron', 5, 10, false, true),
      ],
      participants: {
        'char-tragic': {
          userId: 'user-tragic',
          displayName: 'Tragic',
          characterId: 'char-tragic',
          class: 'Titan',
        },
        'char-nova': {
          userId: 'user-nova',
          displayName: 'Nova',
          characterId: 'char-nova',
          class: 'Warlock',
        },
      },
      loadouts: { 'snap-1': mockLoadout },
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/sessions/sess-1/metrics?teammate=user-tragic&teammate=user-nova',
        ]}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/stats for 1 match with tragic & nova/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();
    expect(screen.queryByText('Cauldron')).not.toBeInTheDocument();
    expect(screen.getAllByText('4.00').length).toBeGreaterThan(0);
  });

  it('renders an empty state and clear action when no matches contain all selected teammates', async () => {
    const user = userEvent.setup();
    mockUseSessionData.mockReturnValue({
      session: {
        id: 'sess-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Split Card',
        summary: {
          totalMatches: 2,
          companions: [
            {
              userId: 'user-tragic',
              displayName: 'Tragic',
              sharedMatches: 1,
              wins: 1,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-tragic',
                  characterId: 'char-tragic',
                  sharedMatches: 1,
                },
              ],
            },
            {
              userId: 'user-nova',
              displayName: 'Nova',
              sharedMatches: 1,
              wins: 1,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-nova',
                  characterId: 'char-nova',
                  sharedMatches: 1,
                },
              ],
            },
          ],
        },
      },
      matches: mockMatches,
      participants: {
        'char-tragic': {
          userId: 'user-tragic',
          displayName: 'Tragic',
          characterId: 'char-tragic',
        },
        'char-nova': {
          userId: 'user-nova',
          displayName: 'Nova',
          characterId: 'char-nova',
        },
      },
      loadouts: { 'snap-1': mockLoadout },
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/sessions/sess-1/metrics?teammate=user-tragic&teammate=user-nova',
        ]}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('No Matches Found with Tragic & Nova'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show all matches/i }));

    expect(screen.getByText('Session Metrics')).toBeInTheDocument();
  });

  it('recalculates metrics for solo-only exclusions, mixed with/without filters, and empty exclusion states', async () => {
    const user = userEvent.setup();
    const baseSessionData = {
      session: {
        id: 'sess-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Mixed Card',
        summary: {
          totalMatches: 4,
          companions: [
            {
              userId: 'user-tragic',
              displayName: 'Tragic',
              sharedMatches: 2,
              wins: 2,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-tragic',
                  characterId: 'char-tragic',
                  sharedMatches: 2,
                },
              ],
            },
            {
              userId: 'user-nova',
              displayName: 'Nova',
              sharedMatches: 2,
              wins: 2,
              losses: 0,
              sessions: [
                {
                  sessionId: 'sess-nova',
                  characterId: 'char-nova',
                  sharedMatches: 2,
                },
              ],
            },
          ],
        },
      },
      participants: {
        'char-tragic': {
          userId: 'user-tragic',
          displayName: 'Tragic',
          characterId: 'char-tragic',
        },
        'char-nova': {
          userId: 'user-nova',
          displayName: 'Nova',
          characterId: 'char-nova',
        },
      },
      loadouts: { 'snap-1': mockLoadout },
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/sess-1',
    };

    mockUseSessionData.mockReturnValue({
      ...baseSessionData,
      matches: [
        makeMetricsMatch('1', 'Javelin-4', 20, 5, true, true),
        makeMetricsMatch('2', 'Burnout', 15, 5, true, false),
        makeMetricsMatch('3', 'Cauldron', 5, 10, false, true),
        makeMetricsMatch('4', 'Pacifica', 12, 6, false, false),
      ],
    });

    // Exclude both companions -> solo Pacifica (K/D 2.00)
    const { unmount: unmountSolo } = render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/sessions/sess-1/metrics?excludeTeammate=user-tragic&excludeTeammate=user-nova',
        ]}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/stats for 1 match without tragic & nova/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Pacifica').length).toBeGreaterThan(0);
    expect(screen.queryByText('Javelin-4')).not.toBeInTheDocument();
    expect(screen.getAllByText('2.00').length).toBeGreaterThan(0);
    unmountSolo();

    // Mixed: with Tragic, without Nova -> Burnout (K/D 3.00)
    const { unmount: unmountMixed } = render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/sessions/sess-1/metrics?teammate=user-tragic&excludeTeammate=user-nova',
        ]}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/stats for 1 match with tragic, without nova/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Burnout').length).toBeGreaterThan(0);
    expect(screen.queryByText('Pacifica')).not.toBeInTheDocument();
    expect(screen.getAllByText('3.00').length).toBeGreaterThan(0);
    unmountMixed();

    // Empty exclusion state when Tragic is in every match
    mockUseSessionData.mockReturnValue({
      ...baseSessionData,
      matches: [makeMetricsMatch('1', 'Javelin-4', 20, 5, true, false)],
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/user-1/c/char-1/sessions/sess-1/metrics?excludeTeammate=user-tragic',
        ]}
      >
        <SessionMetrics
          params={{ id: 'user-1', characterId: 'char-1', sessionId: 'sess-1' }}
          loaderData={undefined as any}
          matches={[] as any}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('No Matches Found without Tragic'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show all matches/i }));
    expect(screen.getByText('Session Metrics')).toBeInTheDocument();
  });
});
