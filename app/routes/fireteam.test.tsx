import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  Outlet,
  type ShouldRevalidateFunctionArgs,
  createRoutesStub,
  data,
  useRevalidator,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { getFireteamData } from '~/.server/fireteam';
import { action as startFireteamSessionsAction } from '~/actions/start-fireteam-sessions';
import { type FireteamMember, startFireteamSessions } from '~/api';
import { toast } from '~/components/ui/sonner';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeCharacter,
  makeFireteamMember,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeActionArgs, makeLoaderArgs } from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';

import { Fireteam, loader, shouldRevalidate } from './fireteam';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/.server/fireteam', () => ({
  getFireteamData: vi.fn(),
}));

vi.mock('~/api', () => ({
  startFireteamSessions: vi.fn(),
}));

vi.mock('~/hooks/use-route-loaders', () => ({
  useIsNavigating: () => [false],
}));

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const makeFireteamCharacter = (id: string, cls: string, title = '') =>
  makeCharacter({
    id,
    class: cls,
    race: 'Awoken',
    light: BigInt(2020),
    emblemURL: '/logo.svg',
    emblemBackgroundURL: '/bg.svg',
    currentTitle: title,
    emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
  });

const mixedMembers: FireteamMember[] = [
  makeFireteamMember({
    id: 'user-1',
    membershipId: 'mem-1',
    displayName: 'ActiveHunter',
    currentCharacterId: 'char-1-hunter',
    characters: [makeFireteamCharacter('char-1-hunter', 'Hunter', 'Flawless')],
    activeSessions: [
      {
        sessionId: 'sess-existing-1',
        characterId: 'char-1-hunter',
        startedAt: new Date('2026-11-25T00:00:00Z'),
        trackComp: true,
      },
    ],
  }),
  makeFireteamMember({
    id: 'user-2',
    membershipId: 'mem-2',
    displayName: 'ReadyTitan',
    characters: [
      makeFireteamCharacter('char-2-titan', 'Titan', 'Iron Lord'),
      makeFireteamCharacter('char-2-warlock', 'Warlock', 'Glorious'),
    ],
  }),
  makeFireteamMember({
    id: 'user-3',
    membershipId: 'mem-3',
    displayName: 'ReadyWarlock',
    characters: [
      makeFireteamCharacter('char-3-warlock', 'Warlock', 'Unbroken'),
    ],
  }),
];

type FireteamLoaderData = ComponentProps<typeof Fireteam>['loaderData'];

function renderFireteamRoute(
  loaderData: Partial<FireteamLoaderData> &
    Pick<FireteamLoaderData, 'members'>,
  options: {
    action?: (args: { request: Request }) => Promise<unknown>;
    useRealAction?: boolean;
    entry?: string;
  } = {},
) {
  const fullLoaderData: FireteamLoaderData = {
    devMockScenario: undefined,
    loadError: undefined,
    ...loaderData,
  };
  const actionHandler = options.useRealAction
    ? ({ request }: { request: Request }) =>
        startFireteamSessionsAction(makeActionArgs({ request }))
    : options.action;

  const Stub = createRoutesStub([
    {
      id: 'fireteam',
      path: '/profile/:id/c/:characterId/fireteam',
      loader: () => fullLoaderData,
      shouldRevalidate,
      Component: Fireteam,
    },
    ...(actionHandler
      ? [
          {
            path: '/action/start-fireteam-sessions',
            action: actionHandler,
          },
        ]
      : []),
  ]);

  return render(
    <Stub
      initialEntries={[
        options.entry ?? '/profile/user-1/c/char-1-hunter/fireteam',
      ]}
      hydrationData={{ loaderData: { fireteam: fullLoaderData } }}
    />,
  );
}

describe('Fireteam Route loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads fireteam members directly from GET /fireteam without reading or writing cookies', async () => {
    vi.mocked(getFireteamData).mockResolvedValueOnce({
      status: 'success',
      fireteam: [
        makeFireteamMember({
          id: 'user-1',
          membershipId: 'mem-1',
          displayName: 'ActiveHunter',
          currentCharacterId: 'char-1-hunter',
          characters: [
            makeFireteamCharacter('char-1-titan', 'Titan'),
            makeFireteamCharacter('char-1-hunter', 'Hunter'),
          ],
          activeSessions: [
            {
              sessionId: 'sess-1',
              characterId: 'char-1-hunter',
              startedAt: new Date('2026-11-25T00:00:00Z'),
            },
          ],
        }),
      ],
    });

    const request = new Request(
      'http://localhost/profile/user-1/c/char-1-hunter/fireteam',
    );
    const result = await loader(
      makeLoaderArgs({
        request,
        params: { id: 'user-1', characterId: 'char-1-hunter' },
      }),
    );

    expect(getFireteamData).toHaveBeenCalledTimes(1);
    expect(result.data.members).toHaveLength(1);
    expect(result.data.members[0].currentCharacterId).toBe('char-1-hunter');
    expect(result.init?.headers).toBeUndefined();
  });

  it('surfaces upstream server error in loadError', async () => {
    vi.mocked(getFireteamData).mockResolvedValueOnce({
      status: 'error',
      error: 'Destiny 2 servers are currently unavailable',
    });

    const request = new Request(
      'http://localhost/profile/user-1/c/char-1-hunter/fireteam',
    );
    const result = await loader(
      makeLoaderArgs({
        request,
        params: { id: 'user-1', characterId: 'char-1-hunter' },
      }),
    );

    expect(result.data.members).toEqual([]);
    expect(result.data.loadError).toBe(
      'Destiny 2 servers are currently unavailable',
    );
    expect(result.init?.headers).toBeUndefined();
  });
});

describe('Fireteam Route shouldRevalidate', () => {
  const baseArgs = {
    currentUrl: new URL('http://localhost/profile/u1/c/c1/fireteam'),
    nextUrl: new URL('http://localhost/profile/u1/c/c1/fireteam'),
    currentParams: {},
    nextParams: {},
    defaultShouldRevalidate: true,
  } satisfies Partial<ShouldRevalidateFunctionArgs>;

  it('skips revalidation when a POST action returns an error or fails', () => {
    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/start-session',
        actionResult: {
          error: { message: 'target user is not in your current fireteam' },
        },
      } as ShouldRevalidateFunctionArgs),
    ).toBe(false);

    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/start-fireteam-sessions',
        actionResult: { ok: false, error: 'Failed to start', status: 503 },
      } as ShouldRevalidateFunctionArgs),
    ).toBe(false);

    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/enable-comp-tracking',
        actionStatus: 403,
        actionResult: data({ error: 'Forbidden' }, { status: 403 }),
      } as ShouldRevalidateFunctionArgs),
    ).toBe(false);
  });

  it('allows revalidation when actions succeed', () => {
    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/start-session',
        actionResult: undefined,
      } as ShouldRevalidateFunctionArgs),
    ).toBe(true);

    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/start-fireteam-sessions',
        actionResult: { ok: true, results: [] },
      } as ShouldRevalidateFunctionArgs),
    ).toBe(true);
  });
});

describe('Fireteam Route Component', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAuth).mockResolvedValue(
      makeAuthResponse({
        id: 'user-1',
        accessToken: 'token-abc',
        primaryMembershipId: 'mem-1',
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders offline empty state when member list is empty', () => {
    renderFireteamRoute({
      members: [],
    });

    expect(screen.getByText('You are currently offline.')).toBeInTheDocument();
    expect(document.title).toBe('Fireteam | 1 Trick');
  });

  it('pre-selects caller currentCharacterId, defaults inactive teammates to Auto (Online Guardian), supports pin & reset, and reconciles resolved characterIds across the API SDK seam', async () => {
    const user = userEvent.setup();
    const callerInactive = makeFireteamMember({
      id: 'user-1',
      membershipId: 'mem-1',
      displayName: 'CallerGuardian',
      currentCharacterId: 'char-1-titan',
      characters: [
        makeFireteamCharacter('char-1-hunter', 'Hunter', 'Flawless'),
        makeFireteamCharacter('char-1-titan', 'Titan', 'Conqueror'),
      ],
    });
    const inactiveTeammate = mixedMembers[1];
    const activeTeammate = makeFireteamMember({
      id: 'user-3',
      membershipId: 'mem-3',
      displayName: 'ActiveWarlock',
      characters: [
        makeFireteamCharacter('char-3-warlock', 'Warlock', 'Unbroken'),
      ],
      activeSessions: [
        {
          sessionId: 'sess-existing-3',
          characterId: 'char-3-warlock',
          startedAt: new Date('2026-11-25T00:00:00Z'),
          trackComp: true,
        },
      ],
    });

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiOk({
        results: [
          {
            userId: 'user-1',
            characterId: 'char-1-titan',
            outcome: 'started',
            session: makeSession({
              id: 'sess-caller-1',
              userId: 'user-1',
              characterId: 'char-1-titan',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
            }),
          },
          {
            userId: 'user-2',
            characterId: 'char-2-warlock',
            outcome: 'started',
            session: makeSession({
              id: 'sess-auto-2',
              userId: 'user-2',
              characterId: 'char-2-warlock',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
            }),
          },
        ],
      }),
    );

    renderFireteamRoute(
      {
        members: [callerInactive, inactiveTeammate, activeTeammate],
      },
      { useRealAction: true },
    );

    // Caller pre-selected to live currentCharacterId (Titan / Conqueror)
    expect(screen.getByText('Online Guardian')).toBeInTheDocument();
    expect(screen.getByText('Conqueror')).toBeInTheDocument();

    // Inactive teammate defaults to Auto (Online Guardian)
    const autoButton = screen.getByRole('button', {
      name: /auto \(online guardian\)/i,
    });
    expect(autoButton).toHaveAttribute('aria-pressed', 'true');

    // Already-active teammate is active and excluded from bulk Start
    expect(
      screen.getByText('2 selected to start · 1 already tracking (skipped)'),
    ).toBeInTheDocument();

    // Pin inactive teammate to Warlock, then reset back to Auto
    await user.click(screen.getByText('Glorious'));
    expect(autoButton).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/pinned to warlock/i)).toBeInTheDocument();

    await user.click(autoButton);
    expect(autoButton).toHaveAttribute('aria-pressed', 'true');

    // Submit bulk Start: caller sends explicit currentCharacterId, Auto teammate omits characterId
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(startFireteamSessions).toHaveBeenCalledTimes(1);
    });
    expect(startFireteamSessions).toHaveBeenCalledWith({
      body: {
        members: [
          { userId: 'user-1', characterId: 'char-1-titan' },
          { userId: 'user-2' },
        ],
        trackComp: false,
      },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-Membership-ID': 'mem-1',
        'X-User-ID': 'user-1',
      },
    });

    // Cards reconcile immediately onto resolved Guardians
    await waitFor(() => {
      expect(screen.getByText('3 Active')).toBeInTheDocument();
    });
    const updatedLiveLinks = screen
      .getAllByRole('link', { name: /view live session/i })
      .map((el) => el.getAttribute('href'));
    expect(updatedLiveLinks).toEqual([
      '/profile/user-1/c/char-1-titan/sessions/sess-caller-1',
      '/profile/user-2/c/char-2-warlock/sessions/sess-auto-2',
      '/profile/user-3/c/char-3-warlock/sessions/sess-existing-3',
    ]);
  });

  it('submits pinned characterId when an inactive Auto teammate is manually pinned', async () => {
    const user = userEvent.setup();
    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiOk({
        results: [
          {
            userId: 'user-2',
            characterId: 'char-2-warlock',
            outcome: 'started',
            session: makeSession({
              id: 'sess-new-2',
              userId: 'user-2',
              characterId: 'char-2-warlock',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            }),
          },
          {
            userId: 'user-3',
            characterId: 'char-3-warlock',
            outcome: 'started',
            session: makeSession({
              id: 'sess-new-3',
              userId: 'user-3',
              characterId: 'char-3-warlock',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            }),
          },
        ],
      }),
    );

    renderFireteamRoute(
      {
        members: mixedMembers,
      },
      { useRealAction: true },
    );

    expect(screen.getByText('Fireteam Overview')).toBeInTheDocument();
    expect(screen.getByText('3 Teammates')).toBeInTheDocument();
    expect(screen.getByText('1 Active')).toHaveAttribute(
      'data-status',
      'active',
    );
    expect(
      screen.getByText('2 selected to start · 1 already tracking (skipped)'),
    ).toBeInTheDocument();

    const initialLiveLinks = screen.getAllByRole('link', {
      name: /view live session/i,
    });
    expect(initialLiveLinks).toHaveLength(1);
    expect(initialLiveLinks[0]).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1-hunter/sessions/sess-existing-1',
    );

    // Pin ReadyTitan to Warlock while leaving ReadyWarlock on Auto
    await user.click(screen.getByText('Glorious'));

    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(startFireteamSessions).toHaveBeenCalledTimes(1);
    });
    expect(startFireteamSessions).toHaveBeenCalledWith({
      body: {
        members: [
          { userId: 'user-2', characterId: 'char-2-warlock' },
          { userId: 'user-3' },
        ],
        trackComp: true,
      },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-Membership-ID': 'mem-1',
        'X-User-ID': 'user-1',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('3 Active')).toBeInTheDocument();
    });

    expect(
      screen.getByText('All teammates are actively tracking a session.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Started 2 fireteam sessions.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        'Started 2 fireteam sessions.',
      );
    });
  });

  it('disables Start Fireteam with a live Retry-After countdown on HTTP 503 and re-enables when expired', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const user = userEvent.setup();
    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Destiny 2 servers are throttling requests',
        }),
        503,
        { 'Retry-After': '4' },
      ),
    );

    renderFireteamRoute(
      {
        members: mixedMembers,
      },
      { useRealAction: true },
    );

    const bulkButton = screen.getByRole('button', {
      name: /start fireteam \(2\)/i,
    });
    await user.click(bulkButton);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Destiny 2 servers are throttling requests',
    );
    expect(screen.getByText('1 Active')).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Retry in 4s' }),
    ).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(
      screen.getByRole('button', { name: 'Retry in 3s' }),
    ).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });

    expect(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    ).toBeEnabled();
  });

  it('steps fallback cooldown 10s -> 20s -> 30s on consecutive 503 responses without explicit Retry-After', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const user = userEvent.setup();
    vi.mocked(startFireteamSessions).mockResolvedValue(
      apiError(
        makeOneTrickError({
          message: 'Destiny 2 servers are temporarily unavailable',
        }),
        503,
      ),
    );

    renderFireteamRoute(
      {
        members: mixedMembers,
      },
      { useRealAction: true },
    );

    // 1st 503 -> 10s
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );
    expect(
      await screen.findByRole('button', { name: 'Retry in 10s' }),
    ).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });

    // 2nd consecutive 503 -> 20s
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );
    expect(
      await screen.findByRole('button', { name: 'Retry in 20s' }),
    ).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(20_000);
    });

    // 3rd consecutive 503 -> 30s
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );
    expect(
      await screen.findByRole('button', { name: 'Retry in 30s' }),
    ).toBeDisabled();
  });

  it('allows an inactive caller to reset a pin or switch directly to Auto (Online Guardian), submitting only userId and reconciling resolved characterId', async () => {
    const user = userEvent.setup();
    const callerInactive = makeFireteamMember({
      id: 'user-1',
      membershipId: 'mem-1',
      displayName: 'CallerGuardian',
      currentCharacterId: 'char-1-titan',
      characters: [
        makeFireteamCharacter('char-1-hunter', 'Hunter', 'Flawless'),
        makeFireteamCharacter('char-1-titan', 'Titan', 'Conqueror'),
      ],
    });

    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiOk({
        results: [
          {
            userId: 'user-1',
            characterId: 'char-1-titan',
            outcome: 'started',
            session: makeSession({
              id: 'sess-caller-auto',
              userId: 'user-1',
              characterId: 'char-1-titan',
              startedAt: new Date('2026-12-18T00:00:00Z'),
              status: 'pending',
              aggregateIds: [],
            }),
          },
        ],
      }),
    );

    renderFireteamRoute(
      {
        members: [callerInactive],
      },
      { useRealAction: true },
    );

    // Pre-selected to currentCharacterId (Titan / Conqueror)
    expect(screen.getByText('Online Guardian')).toBeInTheDocument();
    expect(screen.getByText('Conqueror')).toBeInTheDocument();

    // Pin Hunter, then reset back to Auto (Online Guardian)
    await user.click(screen.getByRole('button', { name: /swap guardian/i }));
    await user.click(screen.getByText('Flawless'));
    expect(screen.getByText('Pinned for this start')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /reset to auto \(online guardian\)/i }),
    );
    expect(
      screen.getByRole('button', { name: /auto \(online guardian\)/i }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );

    await waitFor(() => {
      expect(startFireteamSessions).toHaveBeenCalledTimes(1);
    });
    expect(startFireteamSessions).toHaveBeenCalledWith({
      body: {
        members: [{ userId: 'user-1' }],
        trackComp: false,
      },
      headers: {
        Authorization: 'Bearer token-abc',
        'X-Membership-ID': 'mem-1',
        'X-User-ID': 'user-1',
      },
    });

    // Even when Bungie resolves back to the same characterId as initial currentCharacterId,
    // card immediately reconciles to Active Session on that Guardian.
    await waitFor(() => {
      expect(screen.getByText('1 Active')).toBeInTheDocument();
    });
    expect(
      screen.getByRole('link', { name: /view live session/i }),
    ).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1-titan/sessions/sess-caller-auto',
    );
  });

  it('evicts an ephemeral pin after a session starts so ending that session returns the teammate to Auto rather than resurrecting the old pin', async () => {
    const user = userEvent.setup();
    let phase: 'initial' | 'active' | 'ended' = 'initial';

    const routeLoader = vi.fn(async () => ({
      members: [
        phase === 'active'
          ? withActiveSession(
              mixedMembers[1],
              'sess-pinned-titan',
              'char-2-titan',
              false,
            )
          : mixedMembers[1],
      ],
      devMockScenario: undefined,
      loadError: undefined,
    }));

    const bulkAction = vi.fn(async ({ request }: { request: Request }) => {
      const formData = await request.formData();
      const submittedMembers = JSON.parse(String(formData.get('members')));
      if (phase === 'initial') {
        expect(submittedMembers).toEqual([
          { userId: 'user-2', characterId: 'char-2-titan' },
        ]);
        phase = 'active';
        return {
          ok: true,
          results: [
            {
              userId: 'user-2',
              characterId: 'char-2-titan',
              outcome: 'started',
              session: makeSession({
                id: 'sess-pinned-titan',
                userId: 'user-2',
                characterId: 'char-2-titan',
                startedAt: new Date('2026-12-18T00:00:00Z'),
                status: 'pending',
                aggregateIds: [],
              }),
            },
          ],
        };
      }

      expect(submittedMembers).toEqual([{ userId: 'user-2' }]);
      return {
        ok: true,
        results: [
          {
            userId: 'user-2',
            characterId: 'char-2-warlock',
            outcome: 'started',
            session: makeSession({
              id: 'sess-auto-warlock',
              userId: 'user-2',
              characterId: 'char-2-warlock',
              startedAt: new Date('2026-12-18T00:10:00Z'),
              status: 'pending',
              aggregateIds: [],
            }),
          },
        ],
      };
    });

    const router = renderLiveFireteamRoute(routeLoader, bulkAction);

    expect(await screen.findByText('ReadyTitan')).toBeInTheDocument();

    // Pin Titan and start
    await user.click(screen.getByText('Iron Lord'));
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );
    await waitFor(() => {
      expect(screen.getByText('1 Active')).toBeInTheDocument();
    });

    // Session ends and loader revalidates -> teammate must return to Auto, NOT Titan
    phase = 'ended';
    await act(async () => {
      await router.revalidate();
    });

    const autoButton = await screen.findByRole('button', {
      name: /auto \(online guardian\)/i,
    });
    expect(autoButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );
    await waitFor(() => {
      expect(bulkAction).toHaveBeenCalledTimes(2);
    });
  });

  it.each([
    {
      allActive: false,
      trackComp: true,
      swapActiveToTitan: false,
      expected: [
        {
          userId: 'user-1',
          characterId: 'char-1-hunter',
          expectedSessionId: 'sess-existing-1',
        },
        { userId: 'user-3' },
      ],
    },
    {
      allActive: true,
      trackComp: true,
      swapActiveToTitan: false,
      expected: [
        {
          userId: 'user-1',
          characterId: 'char-1-hunter',
          expectedSessionId: 'sess-existing-1',
        },
      ],
    },
    {
      allActive: false,
      trackComp: false,
      swapActiveToTitan: true,
      expected: [
        { userId: 'user-1', characterId: 'char-1-titan' },
        { userId: 'user-3' },
      ],
    },
  ])(
    'submits the expected targets with allActive=$allActive and trackComp=$trackComp',
    async ({ allActive, trackComp, swapActiveToTitan, expected }) => {
      const user = userEvent.setup();
      const members = [
        {
          ...mixedMembers[0],
          characters: [
            ...mixedMembers[0].characters,
            makeFireteamCharacter('char-1-titan', 'Titan', 'Conqueror'),
          ],
          activeSessions: [
            { ...mixedMembers[0].activeSessions![0], trackComp: false },
          ],
        },
        mixedMembers[1],
        allActive
          ? {
              ...mixedMembers[2],
              activeSessions: [
                {
                  sessionId: 'sess-existing-3',
                  characterId: 'char-3-warlock',
                  startedAt: new Date(),
                  trackComp: true,
                },
              ],
            }
          : mixedMembers[2],
      ];
      const bulkAction = vi.fn(async ({ request }: { request: Request }) => {
        const formData = await request.formData();
        expect(JSON.parse(String(formData.get('members')))).toEqual(expected);
        expect(formData.get('trackComp')).toBe(String(trackComp));

        return {
          ok: true,
          results: expected.map(({ userId, characterId }) => {
            const resolvedCharId = characterId ?? 'char-3-warlock';
            const upgraded = trackComp && userId === 'user-1';
            return {
              userId,
              characterId: resolvedCharId,
              outcome: upgraded ? 'comp_tracking_enabled' : 'started',
              session: makeSession({
                id: upgraded ? 'sess-existing-1' : `sess-started-${userId}`,
                userId,
                characterId: resolvedCharId,
                status: 'pending',
                compTracking: { enabled: trackComp },
              }),
            };
          }),
        };
      });
      renderFireteamRoute(
        {
          members: allActive ? [members[0], members[2]] : members,
        },
        { action: bulkAction },
      );

      if (allActive) {
        expect(
          screen.getByRole('button', { name: 'Start Fireteam' }),
        ).toBeDisabled();
      } else {
        await user.click(
          screen.getByRole('checkbox', { name: /include readytitan/i }),
        );
      }
      if (swapActiveToTitan) {
        await user.click(
          screen.getByRole('button', { name: /swap guardian/i }),
        );
        await user.click(screen.getByText('Conqueror'));
      }
      if (trackComp) {
        await user.click(
          screen.getByRole('checkbox', { name: /track competitive score/i }),
        );
        expect(
          screen.getByText(/1 active session to enable competitive tracking/i),
        ).toBeInTheDocument();
        const include = screen.getByRole('checkbox', {
          name: /include activehunter/i,
        });
        await user.click(include);
        expect(
          screen.getByRole('button', {
            name: allActive ? 'Start Fireteam' : 'Start Fireteam (1)',
          }),
        ).toBeInTheDocument();
        await user.click(include);
      }
      await user.click(
        screen.getByRole('button', {
          name: `Start Fireteam (${expected.length})`,
        }),
      );

      if (trackComp) {
        expect(
          await screen.findByRole('link', {
            name: /activehunter.*competitive tracking enabled/i,
          }),
        ).toHaveAttribute(
          'href',
          '/profile/user-1/c/char-1-hunter/sessions/sess-existing-1',
        );
        if (!allActive) {
          expect(
            screen.getByRole('link', { name: /readywarlock.*started/i }),
          ).toBeInTheDocument();
        }
        expect(
          screen.getByRole('button', { name: 'Start Fireteam' }),
        ).toBeDisabled();
      } else {
        expect(
          await screen.findByRole('link', { name: /activehunter.*started/i }),
        ).toBeInTheDocument();
      }
      expect(bulkAction).toHaveBeenCalledTimes(1);
    },
  );

  it('updates UI state and toast for both started and skipped_active members returned from bulk start', async () => {
    const user = userEvent.setup();
    const bulkActionSpy = vi.fn(async () => ({
      ok: true,
      results: [
        {
          userId: 'user-2',
          characterId: 'char-2-titan',
          outcome: 'skipped_active',
          session: makeSession({
            id: 'sess-race-2',
            userId: 'user-2',
            characterId: 'char-2-titan',
            startedAt: new Date('2026-11-25T00:08:00.000Z'),
            status: 'pending',
            aggregateIds: ['g1'],
          }),
        },
        {
          userId: 'user-3',
          characterId: 'char-3-warlock',
          outcome: 'started',
          session: makeSession({
            id: 'sess-new-3',
            userId: 'user-3',
            characterId: 'char-3-warlock',
            startedAt: new Date('2026-11-25T00:10:00.000Z'),
            status: 'pending',
            aggregateIds: [],
          }),
        },
      ],
    }));

    renderFireteamRoute(
      {
        members: mixedMembers,
      },
      { action: bulkActionSpy },
    );

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText('Started 1 session; skipped 1 already active.'),
      ).toBeInTheDocument();
    });

    expect(toast.success).toHaveBeenCalledWith(
      'Started 1 session; skipped 1 already active.',
    );
    expect(screen.getByText('Already Active (Skipped)')).toBeInTheDocument();
    expect(screen.getByText('Started via Fireteam')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /readytitan.*skipped \(active\)/i }),
    ).toHaveAttribute(
      'href',
      '/profile/user-2/c/char-2-titan/sessions/sess-race-2',
    );
  });

  it('renders Fireteam Overview page header even when player is offline', () => {
    renderFireteamRoute(
      {
        members: [],
      },
      { entry: '/profile/user-1/c/char-1/fireteam' },
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Fireteam Overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText('You are currently offline.')).toBeInTheDocument();
  });

  it('renders upstream load error message instead of claiming player is offline when Bungie is unavailable', () => {
    renderFireteamRoute(
      {
        members: [],
        loadError: 'Destiny 2 servers are currently unavailable',
      },
      { entry: '/profile/user-1/c/char-1/fireteam' },
    );

    expect(screen.getByText('Unable to load Fireteam')).toBeInTheDocument();
    expect(
      screen.getByText('Destiny 2 servers are currently unavailable'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('You are currently offline.'),
    ).not.toBeInTheDocument();
  });

  const withActiveSession = (
    member: FireteamMember,
    sessionId: string,
    characterId: string,
    trackComp = false,
  ): FireteamMember => ({
    ...member,
    activeSessions: [
      {
        sessionId,
        characterId,
        startedAt: new Date('2026-12-14T00:00:00Z'),
        trackComp,
      },
    ],
  });

  const renderLiveFireteamRoute = (
    routeLoader: () => Promise<FireteamLoaderData>,
    startFireteamAction: (args: { request: Request }) => Promise<unknown>,
  ) => {
    let triggerRevalidate!: () => Promise<void>;

    function RevalidatorLayout() {
      const revalidator = useRevalidator();
      triggerRevalidate = () => revalidator.revalidate();
      return <Outlet />;
    }

    const Stub = createRoutesStub([
      {
        Component: RevalidatorLayout,
        children: [
          {
            path: '/profile/:id/c/:characterId/fireteam',
            loader: routeLoader,
            shouldRevalidate,
            HydrateFallback: () => null,
            Component: Fireteam,
          },
        ],
      },
      {
        path: '/action/start-fireteam-sessions',
        action: startFireteamAction,
      },
    ]);

    render(
      <Stub initialEntries={['/profile/user-1/c/char-1-hunter/fireteam']} />,
    );
    return { revalidate: () => triggerRevalidate() };
  };

  it('keeps teammate in fireteam, shows error toast, and allows retry when Auto session start fails transiently', async () => {
    const user = userEvent.setup();
    let startAttempts = 0;
    let sessionStarted = false;

    const routeLoader = vi.fn(async () => ({
      members:
        !sessionStarted && startAttempts > 0
          ? [mixedMembers[0], mixedMembers[1]]
          : [
              mixedMembers[0],
              mixedMembers[1],
              sessionStarted
                ? withActiveSession(
                    mixedMembers[2],
                    'sess-direct-3',
                    'char-3-warlock',
                    true,
                  )
                : mixedMembers[2],
            ],
      devMockScenario: undefined,
      loadError: undefined,
    }));

    const startFireteamAction = vi.fn(
      async ({ request }: { request: Request }) => {
        const formData = await request.formData();
        expect(JSON.parse(String(formData.get('members')))).toEqual([
          { userId: 'user-3' },
        ]);

        startAttempts += 1;
        if (startAttempts === 1) {
          return {
            ok: false,
            error: 'target user is not in your current fireteam',
          };
        }
        sessionStarted = true;
        return {
          ok: true,
          results: [
            {
              userId: 'user-3',
              characterId: 'char-3-warlock',
              outcome: 'started',
              session: makeSession({
                id: 'sess-direct-3',
                userId: 'user-3',
                characterId: 'char-3-warlock',
                startedAt: new Date('2026-12-12T04:54:44Z'),
                status: 'pending',
                aggregateIds: [],
                compTracking: {
                  enabled: true,
                  start: {
                    divisionName: 'Ascendant III',
                    points: 9200,
                    stepIndex: 31,
                  },
                },
              }),
            },
          ],
        };
      },
    );

    renderLiveFireteamRoute(routeLoader, startFireteamAction);

    expect(await screen.findByText('ReadyWarlock')).toBeInTheDocument();
    expect(screen.getByText('3 Teammates')).toBeInTheDocument();
    expect(routeLoader).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('checkbox', { name: /include readytitan/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Teammate was not detected in your current Destiny 2 fireteam. If they are swapping Guardians or loading in, wait a moment and try again.',
      );
    });

    expect(routeLoader).toHaveBeenCalledTimes(1);
    expect(screen.getByText('ReadyWarlock')).toBeInTheDocument();
    expect(screen.getByText('3 Teammates')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /teammate was not detected in your current destiny 2 fireteam/i,
    );

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );

    await waitFor(() => {
      expect(routeLoader).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByText('2 Active')).toBeInTheDocument();
    });
    expect(toast.success).toHaveBeenCalledWith('Started 1 fireteam session.');
    expect(screen.getByText('Ascendant III')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'ReadyWarlock' }),
    ).toBeInTheDocument();
  });

  it('keeps all sessions active and upgrades them when enabling Track Competitive Score after starting without Comp', async () => {
    const user = userEvent.setup();
    let callCount = 0;

    const bulkAction = vi.fn(async ({ request }: { request: Request }) => {
      callCount += 1;
      const formData = await request.formData();
      const submittedMembers = JSON.parse(String(formData.get('members')));
      const trackComp = formData.get('trackComp') === 'true';

      if (callCount === 1) {
        expect(trackComp).toBe(false);
        expect(submittedMembers).toEqual([
          { userId: 'user-2' },
          { userId: 'user-3' },
        ]);
        const resolvedChars: Record<string, string> = {
          'user-2': 'char-2-titan',
          'user-3': 'char-3-warlock',
        };
        return {
          ok: true,
          results: submittedMembers.map(
            (target: { userId: string }, index: number) => ({
              userId: target.userId,
              characterId: resolvedChars[target.userId],
              outcome: 'started',
              session: makeSession({
                id: `sess-started-${index + 2}`,
                userId: target.userId,
                characterId: resolvedChars[target.userId],
                startedAt: new Date('2026-12-14T00:00:00.000Z'),
                status: 'pending',
                aggregateIds: [],
              }),
            }),
          ),
        };
      }

      expect(trackComp).toBe(true);
      expect(submittedMembers).toEqual([
        {
          userId: 'user-1',
          characterId: 'char-1-hunter',
          expectedSessionId: 'sess-existing-1',
        },
        {
          userId: 'user-2',
          characterId: 'char-2-titan',
          expectedSessionId: 'sess-started-2',
        },
        {
          userId: 'user-3',
          characterId: 'char-3-warlock',
          expectedSessionId: 'sess-started-3',
        },
      ]);
      return {
        ok: true,
        results: submittedMembers.map(
          (target: {
            userId: string;
            characterId: string;
            expectedSessionId: string;
          }) => ({
            userId: target.userId,
            characterId: target.characterId,
            outcome: 'comp_tracking_enabled',
            session: makeSession({
              id: target.expectedSessionId,
              userId: target.userId,
              characterId: target.characterId,
              startedAt: new Date('2026-12-14T00:00:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            }),
          }),
        ),
      };
    });

    renderFireteamRoute(
      {
        members: [
          withActiveSession(
            mixedMembers[0],
            'sess-existing-1',
            'char-1-hunter',
            false,
          ),
          mixedMembers[1],
          mixedMembers[2],
        ],
      },
      { action: bulkAction },
    );

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );
    await waitFor(() => {
      expect(screen.getByText('3 Active')).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );
    expect(
      screen.getByText(/3 active sessions to enable competitive tracking/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(3\)/i }),
    );
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        'Enabled Competitive tracking on 3 active sessions.',
      );
    });

    expect(screen.getByText('3 Active')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /view live session/i }),
    ).toHaveLength(3);
    expect(
      screen.getByRole('link', {
        name: /readytitan.*competitive tracking enabled/i,
      }),
    ).toHaveAttribute(
      'href',
      '/profile/user-2/c/char-2-titan/sessions/sess-started-2',
    );
    expect(screen.queryByText('Inactive')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Start Fireteam' }),
    ).toBeDisabled();
    expect(bulkAction).toHaveBeenCalledTimes(2);
  });

  it('preserves a newly started replacement session on loader revalidation when upgrading an older session returns stale_session, and drops ended cached sessions on refresh', async () => {
    const user = userEvent.setup();
    let phase: 'initial' | 'replaced-and-started' | 'ended' = 'initial';

    const routeLoader = vi.fn(async () => ({
      members:
        phase === 'initial'
          ? [
              withActiveSession(
                mixedMembers[0],
                'sess-old-1',
                'char-1-hunter',
                false,
              ),
              mixedMembers[1],
            ]
          : [
              withActiveSession(
                mixedMembers[0],
                'sess-replacement-1',
                'char-1-hunter',
                false,
              ),
              phase === 'replaced-and-started'
                ? withActiveSession(
                    mixedMembers[1],
                    'sess-started-2',
                    'char-2-titan',
                    true,
                  )
                : { ...mixedMembers[1], activeSessions: [] },
            ],
      devMockScenario: undefined,
      loadError: undefined,
    }));

    const bulkAction = vi.fn(async () => {
      phase = 'replaced-and-started';
      return {
        ok: true,
        results: [
          {
            userId: 'user-1',
            characterId: 'char-1-hunter',
            outcome: 'stale_session',
          },
          {
            userId: 'user-2',
            characterId: 'char-2-titan',
            outcome: 'started',
            session: makeSession({
              id: 'sess-started-2',
              userId: 'user-2',
              characterId: 'char-2-titan',
              startedAt: new Date('2026-12-14T00:05:00Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            }),
          },
        ],
      };
    });

    const router = renderLiveFireteamRoute(routeLoader, bulkAction);

    expect(await screen.findByText('ActiveHunter')).toBeInTheDocument();

    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('2 Active')).toBeInTheDocument();
    });
    const liveLinks = screen.getAllByRole('link', {
      name: /view live session/i,
    });
    expect(liveLinks).toHaveLength(2);
    expect(liveLinks[0]).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1-hunter/sessions/sess-replacement-1',
    );
    expect(liveLinks[1]).toHaveAttribute(
      'href',
      '/profile/user-2/c/char-2-titan/sessions/sess-started-2',
    );

    phase = 'ended';
    await act(async () => {
      await router.revalidate();
    });

    await waitFor(() => {
      expect(screen.getByText('1 Active')).toHaveAttribute(
        'data-status',
        'active',
      );
    });
    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });

  it('renders unregistered teammate invite cards with Share 1 Trick and excludes them from bulk start', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({
        id: 'user-1',
        membershipId: 'mem-1',
        primaryMembershipId: 'mem-1',
        accessToken: 'token-123',
      }),
    );
    vi.mocked(startFireteamSessions).mockResolvedValueOnce(
      apiOk({
        results: [
          {
            userId: 'user-2',
            characterId: 'char-2-titan',
            outcome: 'started',
            session: makeSession({
              id: 'sess-user-2',
              userId: 'user-2',
              characterId: 'char-2-titan',
              startedAt: new Date('2026-12-14T00:05:00Z'),
              status: 'pending',
              aggregateIds: [],
            }),
          },
        ],
      }),
    );

    const membersWithUnregistered: FireteamMember[] = [
      { ...mixedMembers[0], registered: true },
      { ...mixedMembers[1], registered: true },
      makeFireteamMember({
        id: '',
        membershipId: 'mem-unreg-1',
        displayName: 'NewFriend#4821',
        characters: [],
        registered: false,
      }),
      makeFireteamMember({
        id: '',
        membershipId: 'mem-unreg-2',
        displayName: '',
        characters: [],
        registered: false,
      }),
    ];

    renderFireteamRoute(
      { members: membersWithUnregistered },
      { useRealAction: true },
    );

    expect(screen.getByText('4 Teammates')).toBeInTheDocument();
    expect(screen.getByText('1 Active')).toBeInTheDocument();
    expect(
      screen.getByText('1 selected to start · 1 already tracking (skipped)'),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('unregistered-member-card')).toHaveLength(2);
    expect(screen.getByText('NewFriend#4821')).toBeInTheDocument();
    expect(screen.getByText('Destiny Guardian')).toBeInTheDocument();
    expect(screen.getAllByText('Not on 1 Trick')).toHaveLength(2);
    expect(
      screen.queryByRole('checkbox', { name: /NewFriend#4821/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: /Destiny Guardian/i }),
    ).not.toBeInTheDocument();

    const shareButtons = screen.getAllByRole('button', {
      name: /share 1 trick/i,
    });
    expect(shareButtons).toHaveLength(2);

    await user.click(shareButtons[0]);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByRole('button', { name: /copied!/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(1\)/i }),
    );
    await waitFor(() => {
      expect(startFireteamSessions).toHaveBeenCalledTimes(1);
    });
    expect(startFireteamSessions).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          members: [{ userId: 'user-2' }],
          trackComp: false,
        },
      }),
    );
    expect(
      await screen.findByText('Started 1 fireteam session.'),
    ).toBeInTheDocument();
    expect(screen.getByText('2 Active')).toBeInTheDocument();
    expect(
      screen.getByText('No teammates are ready to start a session.'),
    ).toBeInTheDocument();
  });
});
