import { act, renderHook, waitFor } from '@testing-library/react';
import { type ReactNode, createContext, useContext } from 'react';
import {
  type ActionFunction,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from '~/components/ui/sonner';

import {
  buildBulkStartFormData,
  useFireteamBulkStart,
} from './use-fireteam-bulk-start';

vi.mock('~/components/ui/sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const SlotContext = createContext<ReactNode>(null);

function RouteSlot() {
  return <>{useContext(SlotContext)}</>;
}

function createRouterWrapper(action: ActionFunction) {
  const router = createMemoryRouter(
    [
      { path: '/', Component: RouteSlot },
      { path: '/action/start-fireteam-sessions', action },
    ],
    { initialEntries: ['/'] },
  );

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <SlotContext.Provider value={children}>
        <RouterProvider router={router} />
      </SlotContext.Provider>
    );
  };
}

describe('buildBulkStartFormData', () => {
  it('serializes targets and trackComp into FormData', () => {
    const targets = [
      { userId: 'u1', characterId: 'c1' },
      { userId: 'u2', characterId: 'c2' },
    ];

    const formData = buildBulkStartFormData(targets, true);

    expect(formData.get('members')).toBe(JSON.stringify(targets));
    expect(formData.get('trackComp')).toBe('true');
    expect(formData.get('mockScenario')).toBeNull();
  });

  it('appends mockScenario when provided in dev mode', () => {
    const formData = buildBulkStartFormData(
      [{ userId: 'u1', characterId: 'c1' }],
      false,
      'mixed',
    );

    expect(formData.get('trackComp')).toBe('false');
    expect(formData.get('mockScenario')).toBe('mixed');
  });
});

describe('useFireteamBulkStart', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits targets, exposes results, fires success toast, and supports dismissing results', async () => {
    const actionSpy = vi.fn(async ({ request }: { request: Request }) => {
      const formData = await request.formData();
      expect(formData.get('members')).toBe(
        JSON.stringify([{ userId: 'u1', characterId: 'c1' }]),
      );
      expect(formData.get('trackComp')).toBe('true');
      expect(formData.get('mockScenario')).toBe('race');

      return {
        ok: true,
        results: [
          {
            userId: 'u1',
            characterId: 'c1',
            outcome: 'started',
            session: {
              id: 'sess-1',
              userId: 'u1',
              characterId: 'c1',
              startedAt: new Date('2026-11-25T00:00:00Z'),
              status: 'pending',
              aggregateIds: [],
            },
          },
        ],
      };
    });

    const { result } = renderHook(() => useFireteamBulkStart('race'), {
      wrapper: createRouterWrapper(actionSpy),
    });

    expect(result.current.isBulkSubmitting).toBe(false);
    expect(result.current.visibleResults).toBeUndefined();

    act(() => {
      result.current.submitBulkStart(
        [{ userId: 'u1', characterId: 'c1' }],
        true,
      );
    });

    await waitFor(() => {
      expect(result.current.visibleResults).toHaveLength(1);
    });

    expect(result.current.bulkResults).toHaveLength(1);
    expect(result.current.errorMessage).toBeUndefined();
    expect(toast.success).toHaveBeenCalledWith('Started 1 fireteam session.');

    act(() => {
      result.current.dismissResults();
    });

    expect(result.current.visibleResults).toBeUndefined();
    expect(result.current.bulkResults).toHaveLength(1);
  });

  it('ignores empty target submissions', () => {
    const actionSpy = vi.fn(async () => ({ ok: true, results: [] }));
    const { result } = renderHook(() => useFireteamBulkStart(), {
      wrapper: createRouterWrapper(actionSpy),
    });

    act(() => {
      result.current.submitBulkStart([], false);
    });

    expect(actionSpy).not.toHaveBeenCalled();
  });

  it('exposes errorMessage and fires error toast when action returns ok: false', async () => {
    const actionSpy = vi.fn(async () => ({
      ok: false,
      error: 'Unable to start fireteam sessions',
    }));

    const { result } = renderHook(() => useFireteamBulkStart(), {
      wrapper: createRouterWrapper(actionSpy),
    });

    act(() => {
      result.current.submitBulkStart(
        [{ userId: 'u1', characterId: 'c1' }],
        false,
      );
    });

    await waitFor(() => {
      expect(result.current.errorMessage).toBe(
        'Unable to start fireteam sessions',
      );
    });

    expect(result.current.bulkResults).toBeUndefined();
    expect(result.current.visibleResults).toBeUndefined();
    expect(toast.error).toHaveBeenCalledWith(
      'Unable to start fireteam sessions',
    );
  });

  it('bridges initial refresh gap and prunes cached live results once loader members show the session ended or replaced', async () => {
    const initialMembers = [
      {
        id: 'u1',
        membershipId: 'm1',
        displayName: 'Guardian One',
        characters: [],
      },
    ];
    const actionSpy = vi.fn(async () => ({
      ok: true,
      results: [
        {
          userId: 'u1',
          characterId: 'c1',
          outcome: 'started',
          session: {
            id: 'sess-a',
            userId: 'u1',
            characterId: 'c1',
            startedAt: new Date('2026-12-14T00:00:00Z'),
            status: 'pending',
            aggregateIds: [],
          },
        },
      ],
    }));

    const { result, rerender } = renderHook(
      ({ members }) => useFireteamBulkStart(undefined, members),
      {
        initialProps: { members: initialMembers },
        wrapper: createRouterWrapper(actionSpy),
      },
    );

    act(() => {
      result.current.submitBulkStart(
        [{ userId: 'u1', characterId: 'c1' }],
        false,
      );
    });

    await waitFor(() => {
      expect(result.current.bulkResults).toHaveLength(1);
    });
    expect(result.current.bulkResults?.[0].session?.id).toBe('sess-a');

    const confirmedMembers = [
      {
        ...initialMembers[0],
        activeSessions: [
          {
            sessionId: 'sess-a',
            characterId: 'c1',
            startedAt: new Date('2026-12-14T00:00:00Z'),
          },
        ],
      },
    ];
    rerender({ members: confirmedMembers });
    expect(result.current.bulkResults).toHaveLength(1);

    const endedMembers = [
      {
        ...initialMembers[0],
        activeSessions: [],
      },
    ];
    rerender({ members: endedMembers });
    expect(result.current.bulkResults).toBeUndefined();
  });

  it('enters countdown cooldown on 503 using retryAfterSeconds and steps 10s -> 20s -> 30s without an explicit value', async () => {
    vi.useFakeTimers();
    try {
      let attempt = 0;
      const actionSpy = vi.fn(async () => {
        attempt += 1;
        if (attempt === 1) {
          return {
            ok: false,
            error: 'Destiny 2 servers are throttling requests',
            status: 503,
            retryAfterSeconds: 3,
          };
        }
        if (attempt === 2) {
          return {
            ok: false,
            error: 'Destiny 2 servers are throttling requests',
            status: 503,
          };
        }
        if (attempt === 3) {
          return {
            ok: false,
            error: 'Destiny 2 servers are throttling requests',
            status: 503,
          };
        }
        return {
          ok: true,
          results: [
            {
              userId: 'u1',
              characterId: 'c1',
              outcome: 'started',
              session: {
                id: 'sess-1',
                userId: 'u1',
                characterId: 'c1',
                startedAt: new Date('2026-12-14T00:00:00Z'),
                status: 'pending',
                aggregateIds: [],
              },
            },
          ],
        };
      });

      const { result } = renderHook(() => useFireteamBulkStart(), {
        wrapper: createRouterWrapper(actionSpy),
      });

      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(3);

      // Blocked during cooldown
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(actionSpy).toHaveBeenCalledTimes(1);

      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(2);

      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);

      // 2nd consecutive 503 without explicit retryAfterSeconds -> 20s
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(20);

      await act(async () => {
        vi.advanceTimersByTime(20_000);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);

      // 3rd consecutive 503 without explicit retryAfterSeconds -> 30s
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(30);

      await act(async () => {
        vi.advanceTimersByTime(30_000);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);

      // Success clears streak
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);
      expect(result.current.bulkResults).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('immediately applies full cooldown on a fresh 503 after an earlier 503 expired and a non-503 result reset throttle state', async () => {
    vi.useFakeTimers();
    try {
      let attempt = 0;
      const actionSpy = vi.fn(async () => {
        attempt += 1;
        if (attempt === 1) {
          return {
            ok: false,
            error: 'Destiny 2 servers are throttling requests',
            status: 503,
            retryAfterSeconds: 2,
          };
        }
        if (attempt === 2) {
          return {
            ok: false,
            error: 'Target user is not in your current fireteam',
          };
        }
        return {
          ok: false,
          error: 'Destiny 2 servers are throttling requests',
          status: 503,
          retryAfterSeconds: 5,
        };
      });

      const { result } = renderHook(() => useFireteamBulkStart(), {
        wrapper: createRouterWrapper(actionSpy),
      });

      // 1st 503 -> expires to remainingSeconds: 0 in tickState
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(2);

      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);

      // Non-503 error resets throttle state
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(0);

      // Fresh 503 must IMMEDIATELY show 5s before any interval tick and block retries
      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(result.current.cooldownSecondsRemaining).toBe(5);

      await act(async () => {
        result.current.submitBulkStart([{ userId: 'u1' }], false);
      });
      expect(actionSpy).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
