import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createLogger } from 'evlog';
import { createRoutesStub } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loggerContext } from '~/.server/logger';
import { type GetActivityResponse, getActivity, getSession } from '~/api';
import { LoadoutCompareStore } from '~/components/loadout-compare-store';
import { CharacterComparison } from '~/layouts/character-layout';
import { apiError, apiOk, makeOneTrickError } from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import { makeActivityHistory, makeSession } from '~/test/session-fixtures';

import { Activity, loader } from './activity';

vi.mock('~/api', () => ({
  getActivity: vi.fn(),
  getSession: vi.fn(),
}));

const sampleActivityResponse: GetActivityResponse = {
  activity: makeActivityHistory({
    instanceId: '17183272072',
    location: 'Eternity',
    activity: 'Crucible',
    description: 'Crucible match',
    mode: 'Clash Quickplay',
    period: new Date('2026-11-26T00:00:00Z'),
    referenceId: BigInt(1),
    activityHash: BigInt(2),
    imageUrl: 'https://www.bungie.net/img/eternity.jpg',
    activityIcon: 'https://www.bungie.net/img/clash.png',
  }),
  teams: [
    { id: '19', teamName: '19', score: '35', standing: 'Victory' },
    { id: '20', teamName: '20', score: '7', standing: 'Defeat' },
  ],
  participants: [
    {
      characterId: 'char-1',
      membershipId: 'mem-1',
      membershipType: 1,
      displayName: 'Zone 6 Weegee',
      displayNameCode: '9629',
      characterClass: 'Hunter',
      lightLevel: 547,
      teamId: '19',
      standing: 0,
      score: { value: 19, displayValue: '19' },
      completed: true,
      userId: 'user-1',
      sessionId: 'sess-1',
      snapshotId: 'snap-1',
      confidenceLevel: 'high',
      performance: {
        playerStats: {
          kills: { value: 15 },
          deaths: { value: 3 },
          assists: { value: 4 },
        },
        weapons: {},
      },
    },
    {
      characterId: 'char-2',
      membershipId: 'mem-2',
      membershipType: 1,
      displayName: 'SessionOnlyAlly',
      displayNameCode: '1234',
      characterClass: 'Titan',
      lightLevel: 540,
      teamId: '19',
      standing: 0,
      score: { value: 10, displayValue: '10' },
      completed: true,
      userId: 'user-2',
      sessionId: 'sess-2',
      confidenceLevel: 'noMatch',
      performance: {
        playerStats: {
          kills: { value: 8 },
          deaths: { value: 4 },
          assists: { value: 2 },
        },
        weapons: {},
      },
    },
    {
      characterId: 'char-3',
      membershipId: 'mem-3',
      membershipType: 1,
      displayName: 'OpponentOne',
      displayNameCode: '5678',
      characterClass: 'Warlock',
      lightLevel: 510,
      teamId: '20',
      standing: 1,
      score: { value: 7, displayValue: '7' },
      completed: true,
      performance: {
        playerStats: {
          kills: { value: 5 },
          deaths: { value: 11 },
          assists: { value: 0 },
        },
        weapons: {},
      },
    },
  ],
  snapshots: {
    'char-1': makeSnapshot({
      id: 'snap-1',
      name: 'Hunter Loadout',
      userId: 'user-1',
      characterId: 'char-1',
      createdAt: new Date('2026-11-26T00:00:00Z'),
      updatedAt: new Date('2026-11-26T00:00:00Z'),
      hash: 'hash-1',
      loadout: {},
      stats: {},
    }),
  },
  users: {},
};

function renderActivityRoute(
  loaderData: Awaited<ReturnType<typeof loader>>,
  entry: string,
  path: string,
) {
  const Stub = createRoutesStub([
    {
      id: 'activity',
      path,
      Component: Activity,
    },
  ]);

  return render(
    <Stub
      initialEntries={[entry]}
      hydrationData={{ loaderData: { activity: loaderData } }}
    />,
  );
}

describe('Activity route loader', () => {
  let mockLog = createLogger();
  let logSetSpy: ReturnType<typeof vi.spyOn>;
  let logErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockLog = createLogger();
    logSetSpy = vi.spyOn(mockLog, 'set');
    logErrorSpy = vi.spyOn(mockLog, 'error');
  });

  it('sets evlog wide-event participant and tracking counts when activity loads', async () => {
    vi.mocked(getActivity).mockResolvedValue(apiOk(sampleActivityResponse));
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    const result = await loader(
      makeLoaderArgs({
        params: {
          id: 'user-1',
          characterId: 'char-1',
          instanceId: '17183272072',
        },
        context,
      }),
    );

    expect(result.error).toBeUndefined();
    expect(result.activityDetails).toBe(sampleActivityResponse);
    expect(logSetSpy).toHaveBeenCalledWith({
      activity: {
        instanceId: '17183272072',
        found: true,
        participantCount: 3,
        trackedLoadoutCount: 1,
        trackedSessionCount: 2,
      },
    });
  });

  it('returns error payload and logs when getActivity fails', async () => {
    vi.mocked(getActivity).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Boom' })),
    );
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    const result = await loader(
      makeLoaderArgs({
        params: {
          id: 'user-1',
          characterId: 'char-1',
          instanceId: 'bad-id',
        },
        context,
      }),
    );

    expect(result).toEqual({
      activityDetails: undefined,
      session: undefined,
      error: 'Failed to load activity',
    });
    expect(logErrorSpy).toHaveBeenCalled();
  });

  it('loads originating session in parallel when sessionId param is provided', async () => {
    const sampleSession = makeSession({ id: 'sess-1', name: 'Trials Card' });
    vi.mocked(getActivity).mockResolvedValue(apiOk(sampleActivityResponse));
    vi.mocked(getSession).mockResolvedValue(apiOk(sampleSession));
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    const result = await loader(
      makeLoaderArgs({
        params: {
          id: 'user-1',
          characterId: 'char-1',
          instanceId: '17183272072',
          sessionId: 'sess-1',
        },
        context,
      }),
    );

    expect(getSession).toHaveBeenCalledWith({
      path: { sessionId: 'sess-1' },
    });
    expect(result.error).toBeUndefined();
    expect(result.activityDetails).toBe(sampleActivityResponse);
    expect(result.session).toBe(sampleSession);
  });

  it('still loads activity when optional originating session lookup rejects', async () => {
    vi.mocked(getActivity).mockResolvedValue(apiOk(sampleActivityResponse));
    vi.mocked(getSession).mockRejectedValue(new Error('Network error'));
    const context = makeRouterContext((ctx) => {
      ctx.set(loggerContext, mockLog);
    });

    const result = await loader(
      makeLoaderArgs({
        params: {
          id: 'user-1',
          characterId: 'char-1',
          instanceId: '17183272072',
          sessionId: 'sess-1',
        },
        context,
      }),
    );

    expect(result.error).toBeUndefined();
    expect(result.activityDetails).toBe(sampleActivityResponse);
    expect(result.session).toBeUndefined();
  });
});

describe('Activity route component', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it('renders full match scoreboard with all participants', () => {
    renderActivityRoute(
      {
        activityDetails: sampleActivityResponse,
        session: undefined,
        error: undefined,
      },
      '/profile/user-1/c/char-1/activities/17183272072',
      '/profile/:id/c/:characterId/activities/:instanceId',
    );

    expect(screen.getByText('Eternity')).toBeInTheDocument();
    expect(screen.getByText('Match Scoreboard')).toBeInTheDocument();
    expect(screen.getByText('3 Guardians')).toBeInTheDocument();
    expect(screen.getByText('Zone 6 Weegee')).toBeInTheDocument();
    expect(screen.getByText('SessionOnlyAlly')).toBeInTheDocument();
    expect(screen.getByText('OpponentOne')).toBeInTheDocument();
    expect(screen.queryByText('Viewing')).not.toBeInTheDocument();
  });

  it.each([
    {
      label: 'owner with a matched build',
      characterId: 'char-1',
      userId: 'user-1',
      matched: true,
      eligible: true,
    },
    {
      label: 'owner with session metrics only',
      characterId: 'char-1',
      userId: 'user-1',
      matched: false,
      eligible: false,
    },
    {
      label: 'another player with a matched build',
      characterId: 'char-1',
      userId: 'another-user',
      matched: true,
      eligible: false,
    },
    {
      label: 'owner viewing a different character',
      characterId: 'another-character',
      userId: 'user-1',
      matched: true,
      eligible: false,
    },
  ])(
    'offers scoreboard comparison for the $label when eligible',
    async ({ characterId, userId, matched, eligible }) => {
      const user = userEvent.setup();
      const characterPath = `/profile/user-1/c/${characterId}`;
      const snapshot = {
        ...sampleActivityResponse.snapshots['char-1'],
        userId,
      };
      const participant = {
        ...sampleActivityResponse.participants[0],
        userId,
        snapshotId: matched ? snapshot.id : undefined,
      };
      const Stub = createRoutesStub([
        {
          path: '/profile/:id/c/:characterId',
          Component: () => (
            <LoadoutCompareStore characterPath={characterPath}>
              <CharacterComparison characterPath={characterPath} />
            </LoadoutCompareStore>
          ),
          children: [
            {
              id: 'activity',
              path: 'activities/:instanceId',
              Component: Activity,
            },
          ],
        },
      ]);
      render(
        <Stub
          initialEntries={[`${characterPath}/activities/17183272072`]}
          hydrationData={{
            loaderData: {
              activity: {
                activityDetails: {
                  ...sampleActivityResponse,
                  participants: [participant],
                  snapshots: matched ? { 'char-1': snapshot } : {},
                },
                error: undefined,
                session: undefined,
              },
            },
          }}
        />,
      );

      await user.click(
        screen.getByRole('button', { name: /inspect .* for zone 6 weegee/i }),
      );
      const sheet = within(screen.getByRole('dialog'));
      if (!eligible) {
        expect(sheet.queryByRole('button', { name: '+ Compare' })).toBeNull();
        return;
      }
      await user.click(sheet.getByRole('button', { name: '+ Compare' }));
      expect(
        sheet.getByRole('button', { name: 'In Compare', pressed: true }),
      ).toBeVisible();
      await user.click(sheet.getByRole('button', { name: 'Close' }));
      const dock = screen.getByRole('region', { name: 'Compare dock' });
      expect(within(dock).getByText('Hunter Loadout')).toBeVisible();
    },
  );

  it('renders not-found empty state when activityDetails is missing', () => {
    renderActivityRoute(
      {
        activityDetails: undefined,
        session: undefined,
        error: 'Activity Not Found',
      },
      '/profile/user-1/c/char-1/activities/missing-id',
      '/profile/:id/c/:characterId/activities/:instanceId',
    );

    expect(screen.getByText('No Activity Found')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Sessions' }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-1/sessions');
  });

  it('links back to the originating session in not-found empty state when sessionId is present', () => {
    renderActivityRoute(
      {
        activityDetails: undefined,
        session: makeSession({ id: 'sess-1', name: 'Trials Card' }),
        error: 'Activity Not Found',
      },
      '/profile/user-1/c/char-1/sessions/sess-1/activities/missing-id',
      '/profile/:id/c/:characterId/sessions/:sessionId/activities/:instanceId',
    );

    expect(
      screen.getByRole('link', { name: 'Back to Session' }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-1/sessions/sess-1');
  });
});
