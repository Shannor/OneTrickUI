import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRoutesStub, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useSessionData } from '~/hooks/use-route-loaders';
import {
  makeSession,
  makeSessionCompanion,
  makeSessionDetail,
  makeSessionLoadout,
  makeSessionMatch,
} from '~/test/session-fixtures';

import { SessionGames } from './session-games';

vi.mock('~/hooks/use-route-loaders', () => ({
  useSessionData: vi.fn(),
  useOptionalProfileData: () => null,
}));

type SessionLoaderData = ReturnType<typeof useSessionData>;

function makeSessionRouteData(
  overrides: Partial<SessionLoaderData> = {},
): SessionLoaderData {
  return {
    ...makeSessionDetail(),
    error: undefined,
    path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/session-1',
    isFireteamMember: false,
    goals: undefined,
    ...overrides,
  };
}

function makeTeamMatch(index: number, location: string, teammates: string[]) {
  return makeSessionMatch({
    id: `agg-${index}`,
    activityId: `inst-${index}`,
    location,
    companions: teammates.map((characterId) =>
      makeSessionCompanion(characterId),
    ),
  });
}

function renderSessionGames(
  entry = '/profile/user-1/c/char-1/sessions/session-1',
) {
  const Stub = createRoutesStub([
    {
      path: '/profile/:id/c/:characterId/sessions/:sessionId',
      Component: SessionGames,
    },
  ]);

  return render(<Stub initialEntries={[entry]} />);
}

describe('SessionGames Route Component', () => {
  it('renders "Get in the Crucible!" empty state when session has no recorded games or matches', () => {
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          name: 'Crucible Warmup',
          aggregateIds: [],
          status: 'pending',
        }),
        matches: [],
        loadouts: {},
        path: 'https://d2onetrick.com/profile/user-1/c/char-1/sessions/session-1',
      }),
    );

    renderSessionGames();

    expect(screen.getByText('Get in the Crucible!')).toBeInTheDocument();
    expect(
      screen.getByText('Play some games so we can get new information!'),
    ).toBeInTheDocument();
    expect(document.title).toBe('Crucible Warmup | 1 Trick');
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute('href'),
    ).toBe('https://d2onetrick.com/profile/user-1/c/char-1/sessions/session-1');
  });

  it('renders "Processing Match Data" empty state when game is recorded but matches are empty', () => {
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          aggregateIds: ['game-1'],
          status: 'pending',
        }),
        matches: [],
        loadouts: {},
      }),
    );

    renderSessionGames();

    expect(screen.getByText('Processing Match Data')).toBeInTheDocument();
    expect(
      screen.getByText(/your game was recorded! stats and match details/i),
    ).toBeInTheDocument();
  });

  it('renders recorded matches without loadouts', () => {
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          aggregateIds: ['game-1'],
          status: 'pending',
        }),
        matches: [makeSessionMatch()],
        loadouts: {},
      }),
    );

    renderSessionGames();

    expect(
      screen.getByRole('heading', { name: 'Javelin-4' }),
    ).toBeInTheDocument();
  });

  it('renders a 44px loadout link pill wrapping both the snapshot name and external link icon', () => {
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          name: 'Trials Run',
          aggregateIds: ['game-1'],
          status: 'complete',
        }),
        matches: [
          makeSessionMatch({ snapshotId: 'snap-1', confidenceLevel: 'high' }),
        ],
        loadouts: {
          'snap-1': makeSessionLoadout({
            id: 'snap-1',
            name: 'Solar Ace Build',
            weapons: [],
            stats: [],
          }),
        },
      }),
    );

    renderSessionGames();

    const loadoutLink = screen.getByRole('link', { name: /solar ace build/i });
    expect(loadoutLink).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1/loadouts/snap-1',
    );
    expect(loadoutLink).toHaveClass('min-h-11');
    expect(loadoutLink.querySelector('svg')).toBeInTheDocument();
  });

  it('navigates to the session-scoped activity URL when clicking a game card', async () => {
    const user = userEvent.setup();
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          name: 'Trials Run',
          aggregateIds: ['game-1'],
          status: 'complete',
        }),
        matches: [
          makeSessionMatch({ snapshotId: 'snap-1', confidenceLevel: 'high' }),
        ],
        loadouts: {
          'snap-1': makeSessionLoadout({
            id: 'snap-1',
            name: 'Solar Ace Build',
            weapons: [],
            stats: [],
          }),
        },
      }),
    );

    let navigatedPathname = '';
    function ActivityDestination() {
      navigatedPathname = useLocation().pathname;
      return <div>Activity Details Page</div>;
    }

    const Stub = createRoutesStub([
      {
        path: '/profile/:id/c/:characterId/sessions/:sessionId',
        Component: SessionGames,
      },
      {
        path: '/profile/:id/c/:characterId/sessions/:sessionId/activities/:instanceId',
        Component: ActivityDestination,
      },
    ]);

    render(
      <Stub initialEntries={['/profile/user-1/c/char-1/sessions/session-1']} />,
    );

    await user.click(screen.getByText('Javelin-4'));

    expect(
      await screen.findByText('Activity Details Page'),
    ).toBeInTheDocument();
    expect(navigatedPathname).toBe(
      '/profile/user-1/c/char-1/sessions/session-1/activities/inst-1',
    );
  });

  it('filters a partial drop-in session (3 of 6 matches) by teammate and renders companion stats and loadout icons on shared matches only', () => {
    const makeMatch = (idx: number, location: string, withCompanion: boolean) =>
      makeSessionMatch({
        id: `agg-${idx}`,
        activityId: `inst-${idx}`,
        location,
        snapshotId: 'snap-owner',
        confidenceLevel: 'high',
        companions: withCompanion
          ? [
              makeSessionCompanion('char-tragic', {
                snapshotId: 'snap-tragic',
                sessionId: 'sess-tragic',
                kills: 16,
                deaths: 8,
                assists: 4,
              }),
            ]
          : [],
      });

    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          userId: 'user-1',
          characterId: 'char-1',
          name: 'Drop-in Trials',
          aggregateIds: ['agg-1', 'agg-2', 'agg-3', 'agg-4', 'agg-5', 'agg-6'],
          status: 'complete',
          summary: {
            totalMatches: 6,
            companions: [
              {
                userId: 'user-tragic',
                displayName: 'Tragic',
                sharedMatches: 3,
                wins: 3,
                losses: 0,
                sessions: [
                  {
                    sessionId: 'sess-tragic',
                    characterId: 'char-tragic',
                    class: 'Titan',
                    emblemUrl: '/img/tragic.jpg',
                    sharedMatches: 3,
                  },
                ],
              },
            ],
          },
        }),
        matches: [
          makeMatch(1, 'Javelin-4', true),
          makeMatch(2, 'Burnout', true),
          makeMatch(3, 'Cauldron', true),
          makeMatch(4, 'Pacifica', false),
          makeMatch(5, 'Wormhaven', false),
          makeMatch(6, 'Solitude', false),
        ],
        participants: {
          'char-tragic': {
            userId: 'user-tragic',
            displayName: 'Tragic',
            characterId: 'char-tragic',
            class: 'Titan',
            emblemUrl: '/img/tragic.jpg',
          },
        },
        loadouts: {
          'snap-owner': makeSessionLoadout({
            id: 'snap-owner',
            characterId: 'char-1',
            name: 'Owner Build',
            weapons: [],
            stats: [],
          }),
        },
        companionLoadouts: {
          'snap-tragic': {
            subclass: { name: 'Striker', icon: '/img/striker.png' },
            weapons: [
              {
                itemHash: 1111n,
                name: 'Rose',
                icon: '/img/rose.png',
                isEnhanced: true,
                hasActiveCatalyst: false,
              },
            ],
          },
        },
      }),
    );

    renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?teammate=user-tragic',
    );

    expect(screen.getByText('Javelin-4')).toBeInTheDocument();
    expect(screen.getByText('Burnout')).toBeInTheDocument();
    expect(screen.getByText('Cauldron')).toBeInTheDocument();
    expect(screen.queryByText('Pacifica')).not.toBeInTheDocument();
    expect(screen.queryByText('Wormhaven')).not.toBeInTheDocument();
    expect(screen.queryByText('Solitude')).not.toBeInTheDocument();

    expect(screen.getAllByAltText('Tragic emblem')).toHaveLength(3);
    expect(screen.getAllByAltText('Striker')).toHaveLength(3);
    expect(screen.getAllByAltText('Rose')).toHaveLength(3);
  });

  it('filters across multiple character sessions when a companion swapped characters mid-session', () => {
    vi.mocked(useSessionData).mockReturnValue(
      makeSessionRouteData({
        session: makeSession({
          id: 'session-1',
          userId: 'user-1',
          characterId: 'char-1',
          name: 'Swap Night',
          aggregateIds: ['agg-1', 'agg-2', 'agg-3'],
          status: 'complete',
          summary: {
            totalMatches: 3,
            companions: [
              {
                userId: 'user-swap',
                displayName: 'Swapper',
                sharedMatches: 2,
                wins: 2,
                losses: 0,
                sessions: [
                  {
                    sessionId: 'sess-swap-titan',
                    characterId: 'char-swap-titan',
                    class: 'Titan',
                    sharedMatches: 1,
                  },
                  {
                    sessionId: 'sess-swap-warlock',
                    characterId: 'char-swap-warlock',
                    class: 'Warlock',
                    sharedMatches: 1,
                  },
                ],
              },
            ],
          },
        }),
        matches: [
          makeSessionMatch({
            id: 'agg-1',
            location: 'Javelin-4',
            companions: [
              makeSessionCompanion('char-swap-titan', {
                sessionId: 'sess-swap-titan',
              }),
            ],
          }),
          makeSessionMatch({
            id: 'agg-2',
            location: 'Dead Cliffs',
            companions: [
              makeSessionCompanion('char-swap-warlock', {
                sessionId: 'sess-swap-warlock',
              }),
            ],
          }),
          makeSessionMatch({ id: 'agg-3', location: 'Midtown' }),
        ],
        participants: {
          'char-swap-titan': {
            userId: 'user-swap',
            displayName: 'Swapper',
            characterId: 'char-swap-titan',
            class: 'Titan',
          },
          'char-swap-warlock': {
            userId: 'user-swap',
            displayName: 'Swapper',
            characterId: 'char-swap-warlock',
            class: 'Warlock',
          },
        },
        loadouts: {
          'snap-1': makeSessionLoadout({
            id: 'snap-1',
            characterId: 'char-1',
            name: 'Owner Build',
            weapons: [],
            stats: [],
          }),
        },
      }),
    );

    renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?teammate=user-swap',
    );

    expect(screen.getByText('Javelin-4')).toBeInTheDocument();
    expect(screen.getByText('Dead Cliffs')).toBeInTheDocument();
    expect(screen.queryByText('Midtown')).not.toBeInTheDocument();
    expect(screen.getByText('Titan')).toBeInTheDocument();
    expect(screen.getByText('Warlock')).toBeInTheDocument();
  });

  it('applies AND semantics when multiple teammates are selected and clears cleanly on empty intersection', async () => {
    const user = userEvent.setup();
    const baseSessionData = makeSessionRouteData({
      session: makeSession({
        id: 'session-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Trio Card',
        aggregateIds: ['agg-1', 'agg-2', 'agg-3'],
        status: 'complete',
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
      }),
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
      loadouts: {
        'snap-owner': makeSessionLoadout({
          id: 'snap-owner',
          characterId: 'char-1',
          name: 'Owner Build',
          weapons: [],
          stats: [],
        }),
      },
    });

    vi.mocked(useSessionData).mockReturnValue({
      ...baseSessionData,
      matches: [
        makeTeamMatch(1, 'Javelin-4', ['char-tragic', 'char-nova']),
        makeTeamMatch(2, 'Burnout', ['char-tragic']),
        makeTeamMatch(3, 'Cauldron', ['char-nova']),
      ],
    });

    const { unmount } = renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?teammate=user-tragic&teammate=user-nova',
    );
    expect(screen.getByText('Javelin-4')).toBeInTheDocument();
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();
    expect(screen.queryByText('Cauldron')).not.toBeInTheDocument();
    unmount();

    vi.mocked(useSessionData).mockReturnValue({
      ...baseSessionData,
      matches: [
        makeTeamMatch(2, 'Burnout', ['char-tragic']),
        makeTeamMatch(3, 'Cauldron', ['char-nova']),
      ],
    });

    renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?teammate=user-tragic&teammate=user-nova',
    );

    expect(
      screen.getByText('No Matches Found with Tragic & Nova'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show all matches/i }));

    expect(screen.getByText('Burnout')).toBeInTheDocument();
    expect(screen.getByText('Cauldron')).toBeInTheDocument();
  });

  it('filters down to solo matches when excluding all companions, supports mixed with/without filters, and clears empty exclusion states', async () => {
    const user = userEvent.setup();
    const baseData = makeSessionRouteData({
      session: makeSession({
        id: 'session-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Mixed Session',
        aggregateIds: ['agg-1', 'agg-2', 'agg-3', 'agg-4'],
        status: 'complete',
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
      }),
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
      loadouts: {
        'snap-owner': makeSessionLoadout({
          id: 'snap-owner',
          characterId: 'char-1',
          name: 'Owner Build',
          weapons: [],
          stats: [],
        }),
      },
    });

    vi.mocked(useSessionData).mockReturnValue({
      ...baseData,
      matches: [
        makeTeamMatch(1, 'Javelin-4', ['char-tragic', 'char-nova']),
        makeTeamMatch(2, 'Burnout', ['char-tragic']),
        makeTeamMatch(3, 'Cauldron', ['char-nova']),
        makeTeamMatch(4, 'Pacifica', []),
      ],
    });

    const { unmount: unmountSolo } = renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?excludeTeammate=user-tragic&excludeTeammate=user-nova',
    );
    expect(screen.getByText('Pacifica')).toBeInTheDocument();
    expect(screen.queryByText('Javelin-4')).not.toBeInTheDocument();
    expect(screen.queryByText('Burnout')).not.toBeInTheDocument();
    expect(screen.queryByText('Cauldron')).not.toBeInTheDocument();
    unmountSolo();

    const { unmount: unmountMixed } = renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?teammate=user-tragic&excludeTeammate=user-nova',
    );
    expect(screen.getByText('Burnout')).toBeInTheDocument();
    expect(screen.queryByText('Javelin-4')).not.toBeInTheDocument();
    expect(screen.queryByText('Cauldron')).not.toBeInTheDocument();
    expect(screen.queryByText('Pacifica')).not.toBeInTheDocument();
    unmountMixed();

    vi.mocked(useSessionData).mockReturnValue({
      ...baseData,
      matches: [makeTeamMatch(1, 'Javelin-4', ['char-tragic'])],
    });
    renderSessionGames(
      '/profile/user-1/c/char-1/sessions/session-1?excludeTeammate=user-tragic',
    );
    expect(
      screen.getByText('No Matches Found without Tragic'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show all matches/i }));
    expect(screen.getByText('Javelin-4')).toBeInTheDocument();
  });
});
