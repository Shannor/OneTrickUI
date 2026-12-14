import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import {
  RouterProvider,
  type ShouldRevalidateFunctionArgs,
  createMemoryRouter,
  data,
  useLoaderData,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getFireteamData } from '~/.server/fireteam';
import { setPreferences } from '~/.server/preferences';
import type { FireteamMember } from '~/api';
import { toast } from '~/components/ui/sonner';

import { Fireteam, loader, shouldRevalidate } from './fireteam';

vi.mock('~/.server/fireteam', () => ({
  getFireteamData: vi.fn(),
}));

vi.mock('~/.server/preferences', () => ({
  getPreferences: vi.fn(),
  setPreferences: vi.fn(),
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

const makeCharacter = (
  id: string,
  cls: string,
  title = '',
): FireteamMember['characters'][number] => ({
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
  {
    id: 'user-1',
    membershipId: 'mem-1',
    displayName: 'ActiveHunter',
    characters: [makeCharacter('char-1-hunter', 'Hunter', 'Flawless')],
    activeSessions: [
      {
        sessionId: 'sess-existing-1',
        characterId: 'char-1-hunter',
        startedAt: new Date('2026-11-25T00:00:00Z'),
        trackComp: true,
      },
    ],
  },
  {
    id: 'user-2',
    membershipId: 'mem-2',
    displayName: 'ReadyTitan',
    characters: [
      makeCharacter('char-2-titan', 'Titan', 'Iron Lord'),
      makeCharacter('char-2-warlock', 'Warlock', 'Glorious'),
    ],
  },
  {
    id: 'user-3',
    membershipId: 'mem-3',
    displayName: 'ReadyWarlock',
    characters: [makeCharacter('char-3-warlock', 'Warlock', 'Unbroken')],
  },
];

describe('Fireteam Route loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setPreferences).mockResolvedValue({
      headers: { 'Set-Cookie': 'prefs=1' },
    });
  });

  it('loads fireteam members directly from GET /fireteam activeSessions without extra per-member requests', async () => {
    vi.mocked(getFireteamData).mockResolvedValueOnce({
      status: 'success',
      fireteam: [
        {
          id: 'user-1',
          membershipId: 'mem-1',
          displayName: 'ActiveHunter',
          characters: [
            makeCharacter('char-1-titan', 'Titan'),
            makeCharacter('char-1-hunter', 'Hunter'),
          ],
          activeSessions: [
            {
              sessionId: 'sess-1',
              characterId: 'char-1-hunter',
              startedAt: new Date('2026-11-25T00:00:00Z'),
            },
          ],
        },
      ],
      selectedCharacters: undefined,
    });

    const request = new Request(
      'http://localhost/profile/user-1/c/char-1-hunter/fireteam',
    );
    const result = (await loader({ request } as never)) as {
      data: {
        members: FireteamMember[];
        fireteamMemWithCharacters: Record<string, string>;
      };
    };

    expect(getFireteamData).toHaveBeenCalledTimes(1);
    expect(result.data.members).toHaveLength(1);
    expect(result.data.fireteamMemWithCharacters['user-1']).toBe(
      'char-1-hunter',
    );
  });

  it('preserves saved character preferences for absent teammates during transient party drops', async () => {
    vi.mocked(getFireteamData).mockResolvedValueOnce({
      status: 'success',
      fireteam: [mixedMembers[0], mixedMembers[1]],
      selectedCharacters: {
        'user-1': 'char-1-hunter',
        'user-2': 'char-2-warlock',
        'user-3': 'char-3-warlock',
        'mem-3': 'char-3-warlock',
      },
    });

    const request = new Request(
      'http://localhost/profile/user-1/c/char-1-hunter/fireteam',
    );
    const result = (await loader({ request } as never)) as {
      data: {
        members: FireteamMember[];
        fireteamMemWithCharacters: Record<string, string>;
      };
    };

    expect(result.data.members).toHaveLength(2);
    expect(setPreferences).toHaveBeenCalledWith(request, {
      fireteam: {
        'user-1': 'char-1-hunter',
        'mem-1': 'char-1-hunter',
        'user-2': 'char-2-warlock',
        'mem-2': 'char-2-warlock',
        'user-3': 'char-3-warlock',
        'mem-3': 'char-3-warlock',
      },
    });
  });

  it('surfaces upstream server error in loadError without overwriting saved preferences', async () => {
    vi.mocked(getFireteamData).mockResolvedValueOnce({
      status: 'error',
      error: 'Destiny 2 servers are currently unavailable',
    });

    const request = new Request(
      'http://localhost/profile/user-1/c/char-1-hunter/fireteam',
    );
    const result = (await loader({ request } as never)) as {
      data: {
        members: FireteamMember[];
        loadError?: string;
      };
    };

    expect(result.data.members).toEqual([]);
    expect(result.data.loadError).toBe(
      'Destiny 2 servers are currently unavailable',
    );
    expect(setPreferences).not.toHaveBeenCalled();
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
        actionResult: { ok: false, error: 'Failed to start' },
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

    expect(
      shouldRevalidate({
        ...baseArgs,
        formMethod: 'POST',
        formAction: '/action/set-fireteam',
        actionResult: null,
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
    vi.clearAllMocks();
  });

  it('renders offline empty state when member list is empty', () => {
    const props = {
      loaderData: {
        members: [],
        fireteamMemWithCharacters: {},
      },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [
        {
          path: '/fireteam',
          element: <Fireteam {...props} />,
        },
      ],
      {
        initialEntries: ['/fireteam'],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText('You are currently offline.')).toBeInTheDocument();
    expect(document.title).toBe('Fireteam | 1 Trick');
  });

  it('renders mixed fireteam state (1 already active, 2 ready) and submits one bulk start request', async () => {
    const user = userEvent.setup();
    const bulkActionSpy = vi.fn(async ({ request }: { request: Request }) => {
      const formData = await request.formData();
      const submittedMembers = JSON.parse(String(formData.get('members')));
      const trackComp = formData.get('trackComp') === 'true';

      expect(submittedMembers).toEqual([
        { userId: 'user-2', characterId: 'char-2-warlock' },
        { userId: 'user-3', characterId: 'char-3-warlock' },
      ]);
      expect(trackComp).toBe(true);

      return {
        ok: true,
        results: [
          {
            userId: 'user-2',
            characterId: 'char-2-warlock',
            outcome: 'started',
            session: {
              id: 'sess-new-2',
              userId: 'user-2',
              characterId: 'char-2-warlock',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            },
          },
          {
            userId: 'user-3',
            characterId: 'char-3-warlock',
            outcome: 'started',
            session: {
              id: 'sess-new-3',
              userId: 'user-3',
              characterId: 'char-3-warlock',
              startedAt: new Date('2026-11-25T00:10:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            },
          },
        ],
      };
    });

    const props = {
      loaderData: {
        members: mixedMembers,
        fireteamMemWithCharacters: {
          'user-1': 'char-1-hunter',
          'user-2': 'char-2-titan',
          'user-3': 'char-3-warlock',
        },
      },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [
        {
          path: '/fireteam',
          element: <Fireteam {...props} />,
        },
        {
          path: '/action/start-fireteam-sessions',
          action: bulkActionSpy,
        },
      ],
      {
        initialEntries: ['/fireteam'],
      },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Fireteam Overview')).toBeInTheDocument();
    expect(screen.getByText('3 Teammates')).toBeInTheDocument();
    expect(screen.getByText('1 Active')).toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: /swap guardian/i }));
    await user.click(screen.getByText('Glorious'));

    await user.click(
      screen.getByRole('checkbox', { name: /track competitive score/i }),
    );

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(bulkActionSpy).toHaveBeenCalledTimes(1);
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
    expect(toast.success).toHaveBeenCalledWith('Started 2 fireteam sessions.');

    const updatedLiveLinks = screen
      .getAllByRole('link', { name: /view live session/i })
      .map((el) => el.getAttribute('href'));
    expect(updatedLiveLinks).toEqual([
      '/profile/user-1/c/char-1-hunter/sessions/sess-existing-1',
      '/profile/user-2/c/char-2-warlock/sessions/sess-new-2',
      '/profile/user-3/c/char-3-warlock/sessions/sess-new-3',
    ]);
  });

  it.each([
    {
      allActive: false,
      trackComp: true,
      expected: [
        {
          userId: 'user-1',
          characterId: 'char-1-hunter',
          expectedSessionId: 'sess-existing-1',
        },
        { userId: 'user-3', characterId: 'char-3-warlock' },
      ],
    },
    {
      allActive: true,
      trackComp: true,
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
      expected: [
        { userId: 'user-1', characterId: 'char-1-titan' },
        { userId: 'user-3', characterId: 'char-3-warlock' },
      ],
    },
  ])(
    'submits the expected targets with allActive=$allActive and trackComp=$trackComp',
    async ({ allActive, trackComp, expected }) => {
      const user = userEvent.setup();
      const members = [
        {
          ...mixedMembers[0],
          characters: [
            ...mixedMembers[0].characters,
            makeCharacter('char-1-titan', 'Titan'),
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
            const upgraded = trackComp && userId === 'user-1';
            return {
              userId,
              characterId,
              outcome: upgraded ? 'comp_tracking_enabled' : 'started',
              session: {
                id: upgraded ? 'sess-existing-1' : `sess-started-${userId}`,
                userId,
                characterId,
                status: 'pending',
                compTracking: { enabled: trackComp },
              },
            };
          }),
        };
      });
      const props = {
        loaderData: {
          members: allActive ? [members[0], members[2]] : members,
          fireteamMemWithCharacters: {
            'user-1': allActive ? 'char-1-hunter' : 'char-1-titan',
            'user-2': 'char-2-titan',
            'user-3': 'char-3-warlock',
          },
        },
      } as unknown as ComponentProps<typeof Fireteam>;
      const router = createMemoryRouter(
        [
          { path: '/fireteam', element: <Fireteam {...props} /> },
          { path: '/action/start-fireteam-sessions', action: bulkAction },
        ],
        { initialEntries: ['/fireteam'] },
      );
      render(<RouterProvider router={router} />);

      if (allActive) {
        expect(
          screen.getByRole('button', { name: 'Start Fireteam' }),
        ).toBeDisabled();
      } else {
        await user.click(
          screen.getByRole('checkbox', { name: /include readytitan/i }),
        );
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
          expect(screen.getByText('Tracking Comp')).toBeInTheDocument();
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
          session: {
            id: 'sess-race-2',
            userId: 'user-2',
            characterId: 'char-2-titan',
            startedAt: new Date('2026-11-25T00:08:00.000Z'),
            status: 'pending',
            aggregateIds: ['g1'],
          },
        },
        {
          userId: 'user-3',
          characterId: 'char-3-warlock',
          outcome: 'started',
          session: {
            id: 'sess-new-3',
            userId: 'user-3',
            characterId: 'char-3-warlock',
            startedAt: new Date('2026-11-25T00:10:00.000Z'),
            status: 'pending',
            aggregateIds: [],
          },
        },
      ],
    }));

    const props = {
      loaderData: {
        members: mixedMembers,
        fireteamMemWithCharacters: {
          'user-1': 'char-1-hunter',
          'user-2': 'char-2-titan',
          'user-3': 'char-3-warlock',
        },
      },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [
        {
          path: '/fireteam',
          element: <Fireteam {...props} />,
        },
        {
          path: '/action/start-fireteam-sessions',
          action: bulkActionSpy,
        },
      ],
      {
        initialEntries: ['/fireteam'],
      },
    );

    render(<RouterProvider router={router} />);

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
    const props = {
      loaderData: {
        members: [],
        fireteamMemWithCharacters: {},
      },
      params: { id: 'user-1', characterId: 'char-1' },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [{ path: '/fireteam', element: <Fireteam {...props} /> }],
      { initialEntries: ['/fireteam'] },
    );

    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Fireteam Overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText('You are currently offline.')).toBeInTheDocument();
  });

  it('renders upstream load error message instead of claiming player is offline when Bungie is unavailable', () => {
    const props = {
      loaderData: {
        members: [],
        fireteamMemWithCharacters: {},
        loadError: 'Destiny 2 servers are currently unavailable',
      },
      params: { id: 'user-1', characterId: 'char-1' },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [{ path: '/fireteam', element: <Fireteam {...props} /> }],
      { initialEntries: ['/fireteam'] },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Unable to load Fireteam')).toBeInTheDocument();
    expect(
      screen.getByText('Destiny 2 servers are currently unavailable'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('You are currently offline.'),
    ).not.toBeInTheDocument();
  });

  it('keeps teammate in fireteam, shows error toast, and allows retry when direct session start fails transiently', async () => {
    const user = userEvent.setup();
    let directStartAttempts = 0;
    let sessionStarted = false;

    const routeLoader = vi.fn(async () => {
      if (!sessionStarted && directStartAttempts > 0) {
        return {
          members: [mixedMembers[0], mixedMembers[1]],
          fireteamMemWithCharacters: {
            'user-1': 'char-1-hunter',
            'user-2': 'char-2-titan',
          },
          devMockScenario: undefined,
          loadError: undefined,
        };
      }

      const thirdMember: FireteamMember = sessionStarted
        ? {
            ...mixedMembers[2],
            activeSessions: [
              {
                sessionId: 'sess-direct-3',
                characterId: 'char-3-warlock',
                startedAt: new Date('2026-12-12T04:54:44Z'),
                trackComp: true,
              },
            ],
          }
        : mixedMembers[2];

      return {
        members: [mixedMembers[0], mixedMembers[1], thirdMember],
        fireteamMemWithCharacters: {
          'user-1': 'char-1-hunter',
          'user-2': 'char-2-titan',
          'user-3': 'char-3-warlock',
        },
        devMockScenario: undefined,
        loadError: undefined,
      };
    });

    function LiveFireteamRoute() {
      const loaderData = useLoaderData() as ComponentProps<
        typeof Fireteam
      >['loaderData'];
      return (
        <Fireteam
          {...({
            loaderData,
            params: { id: 'user-1', characterId: 'char-1-hunter' },
          } as unknown as ComponentProps<typeof Fireteam>)}
        />
      );
    }

    const startFireteamAction = vi.fn(
      async ({ request }: { request: Request }) => {
        const formData = await request.formData();
        expect(JSON.parse(String(formData.get('members')))).toEqual([
          { userId: 'user-3', characterId: 'char-3-warlock' },
        ]);

        directStartAttempts += 1;
        if (directStartAttempts === 1) {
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
              session: {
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
              },
            },
          ],
        };
      },
    );

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/fireteam',
          loader: routeLoader,
          shouldRevalidate,
          Component: LiveFireteamRoute,
        },
        {
          path: '/action/start-fireteam-sessions',
          action: startFireteamAction,
        },
      ],
      { initialEntries: ['/profile/user-1/c/char-1-hunter/fireteam'] },
    );

    render(<RouterProvider router={router} />);

    expect(await screen.findByText('ReadyWarlock')).toBeInTheDocument();
    expect(screen.getByText('3 Teammates')).toBeInTheDocument();
    expect(routeLoader).toHaveBeenCalledTimes(1);

    const directStartButtons = screen.getAllByRole('button', {
      name: /^start a session$/i,
    });
    await user.click(directStartButtons[directStartButtons.length - 1]);

    await user.click(screen.getByRole('button', { name: /^start session$/i }));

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

    await user.click(screen.getByRole('button', { name: /^start session$/i }));

    await waitFor(() => {
      expect(routeLoader).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByText('2 Active')).toBeInTheDocument();
    });
    expect(toast.success).toHaveBeenCalledWith('Started 1 fireteam session.');
    expect(screen.getByText('Ascendant III')).toBeInTheDocument();
    expect(screen.getByText('ReadyWarlock')).toBeInTheDocument();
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
          { userId: 'user-2', characterId: 'char-2-titan' },
          { userId: 'user-3', characterId: 'char-3-warlock' },
        ]);
        return {
          ok: true,
          results: [
            {
              userId: 'user-2',
              characterId: 'char-2-titan',
              outcome: 'started',
              session: {
                id: 'sess-started-2',
                userId: 'user-2',
                characterId: 'char-2-titan',
                startedAt: new Date('2026-12-14T00:00:00.000Z'),
                status: 'pending',
                aggregateIds: [],
              },
            },
            {
              userId: 'user-3',
              characterId: 'char-3-warlock',
              outcome: 'started',
              session: {
                id: 'sess-started-3',
                userId: 'user-3',
                characterId: 'char-3-warlock',
                startedAt: new Date('2026-12-14T00:00:00.000Z'),
                status: 'pending',
                aggregateIds: [],
              },
            },
          ],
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
            session: {
              id: target.expectedSessionId,
              userId: target.userId,
              characterId: target.characterId,
              startedAt: new Date('2026-12-14T00:00:00.000Z'),
              status: 'pending',
              aggregateIds: [],
              compTracking: { enabled: true },
            },
          }),
        ),
      };
    });

    const membersWithoutComp: FireteamMember[] = [
      {
        ...mixedMembers[0],
        activeSessions: [
          { ...mixedMembers[0].activeSessions![0], trackComp: false },
        ],
      },
      mixedMembers[1],
      mixedMembers[2],
    ];

    const props = {
      loaderData: {
        members: membersWithoutComp,
        fireteamMemWithCharacters: {
          'user-1': 'char-1-hunter',
          'user-2': 'char-2-titan',
          'user-3': 'char-3-warlock',
        },
      },
    } as unknown as ComponentProps<typeof Fireteam>;

    const router = createMemoryRouter(
      [
        { path: '/fireteam', element: <Fireteam {...props} /> },
        { path: '/action/start-fireteam-sessions', action: bulkAction },
      ],
      { initialEntries: ['/fireteam'] },
    );

    render(<RouterProvider router={router} />);

    await user.click(
      screen.getByRole('button', { name: /start fireteam \(2\)/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('3 Active')).toBeInTheDocument();
    });
    expect(
      screen.getAllByRole('link', { name: /view live session/i }),
    ).toHaveLength(3);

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
        name: /activehunter.*competitive tracking enabled/i,
      }),
    ).toHaveAttribute(
      'href',
      '/profile/user-1/c/char-1-hunter/sessions/sess-existing-1',
    );
    expect(
      screen.getByRole('link', {
        name: /readytitan.*competitive tracking enabled/i,
      }),
    ).toHaveAttribute(
      'href',
      '/profile/user-2/c/char-2-titan/sessions/sess-started-2',
    );
    expect(
      screen.getByRole('link', {
        name: /readywarlock.*competitive tracking enabled/i,
      }),
    ).toHaveAttribute(
      'href',
      '/profile/user-3/c/char-3-warlock/sessions/sess-started-3',
    );
    expect(screen.queryByText('Inactive')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Start Fireteam' }),
    ).toBeDisabled();
    expect(bulkAction).toHaveBeenCalledTimes(2);
  });

  it('preserves a newly started replacement session on loader revalidation when upgrading an older session returns stale_session, and drops ended cached sessions on refresh', async () => {
    const user = userEvent.setup();
    let loaderPhase: 'initial' | 'replaced-and-started' | 'ended' = 'initial';
    let actionCall = 0;

    const routeLoader = vi.fn(async () => {
      if (loaderPhase === 'initial') {
        return {
          members: [
            {
              ...mixedMembers[0],
              activeSessions: [
                {
                  sessionId: 'sess-old-1',
                  characterId: 'char-1-hunter',
                  startedAt: new Date('2026-12-14T00:00:00Z'),
                  trackComp: false,
                },
              ],
            },
            mixedMembers[1],
          ],
          fireteamMemWithCharacters: {
            'user-1': 'char-1-hunter',
            'user-2': 'char-2-titan',
          },
          devMockScenario: undefined,
          loadError: undefined,
        };
      }

      if (loaderPhase === 'replaced-and-started') {
        return {
          members: [
            {
              ...mixedMembers[0],
              activeSessions: [
                {
                  sessionId: 'sess-replacement-1',
                  characterId: 'char-1-hunter',
                  startedAt: new Date('2026-12-14T00:05:00Z'),
                  trackComp: false,
                },
              ],
            },
            {
              ...mixedMembers[1],
              activeSessions: [
                {
                  sessionId: 'sess-started-2',
                  characterId: 'char-2-titan',
                  startedAt: new Date('2026-12-14T00:05:00Z'),
                  trackComp: true,
                },
              ],
            },
          ],
          fireteamMemWithCharacters: {
            'user-1': 'char-1-hunter',
            'user-2': 'char-2-titan',
          },
          devMockScenario: undefined,
          loadError: undefined,
        };
      }

      return {
        members: [
          {
            ...mixedMembers[0],
            activeSessions: [
              {
                sessionId: 'sess-replacement-1',
                characterId: 'char-1-hunter',
                startedAt: new Date('2026-12-14T00:05:00Z'),
                trackComp: false,
              },
            ],
          },
          {
            ...mixedMembers[1],
            activeSessions: [],
          },
        ],
        fireteamMemWithCharacters: {
          'user-1': 'char-1-hunter',
          'user-2': 'char-2-titan',
        },
        devMockScenario: undefined,
        loadError: undefined,
      };
    });

    function LiveFireteamRoute() {
      const loaderData = useLoaderData() as ComponentProps<
        typeof Fireteam
      >['loaderData'];
      return (
        <Fireteam
          {...({
            loaderData,
            params: { id: 'user-1', characterId: 'char-1-hunter' },
          } as unknown as ComponentProps<typeof Fireteam>)}
        />
      );
    }

    const bulkAction = vi.fn(async () => {
      actionCall += 1;
      if (actionCall === 1) {
        loaderPhase = 'replaced-and-started';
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
              session: {
                id: 'sess-started-2',
                userId: 'user-2',
                characterId: 'char-2-titan',
                startedAt: new Date('2026-12-14T00:05:00Z'),
                status: 'pending',
                aggregateIds: [],
                compTracking: { enabled: true },
              },
            },
          ],
        };
      }
      return { ok: true, results: [] };
    });

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId/fireteam',
          loader: routeLoader,
          shouldRevalidate,
          Component: LiveFireteamRoute,
        },
        {
          path: '/action/start-fireteam-sessions',
          action: bulkAction,
        },
      ],
      { initialEntries: ['/profile/user-1/c/char-1-hunter/fireteam'] },
    );

    render(<RouterProvider router={router} />);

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

    loaderPhase = 'ended';
    await act(async () => {
      await router.revalidate();
    });

    await waitFor(() => {
      expect(screen.getByText('1 Active')).toBeInTheDocument();
    });
    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });
});
