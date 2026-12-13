import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import {
  type CharacterGoals,
  type PlayerGoal,
  createCharacterGoal,
  listCharacterGoals,
} from '~/api';

import { action } from './create-player-goal';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/api', () => ({
  createCharacterGoal: vi.fn(),
  listCharacterGoals: vi.fn(),
}));

function submit(fields: Record<string, string>) {
  return action({
    request: new Request('https://example.com/action/goals/owner/hunter', {
      method: 'POST',
      headers: { Cookie: '__auth_session=test' },
      body: new URLSearchParams(fields),
    }),
    params: { userId: 'owner', characterId: 'hunter' },
  } as Parameters<typeof action>[0]);
}

const emptyGoals: CharacterGoals = {
  goals: [],
  suggestions: [
    { type: 'rolling_kd', target: 1, window: 20, baselineValue: 0.88 },
  ],
  needsTrackedMatches: false,
};

const savedGoal: PlayerGoal = {
  id: 'saved-goal',
  type: 'rolling_kd',
  source: 'system',
  status: 'active',
  window: 20,
  target: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
  progress: { matchesPlayed: 0, decidedMatches: 0 },
};

const goalList = (goals: PlayerGoal[] = []) =>
  ({
    data: { ...emptyGoals, goals },
    response: new Response(),
  }) as Awaited<ReturnType<typeof listCharacterGoals>>;

const lostResponse = {
  error: new TypeError('Network error'),
  response: undefined,
} as unknown as Awaited<ReturnType<typeof createCharacterGoal>>;

describe('create player goal action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(listCharacterGoals).mockResolvedValue(goalList());
    vi.mocked(createCharacterGoal).mockRejectedValue(
      new Error('Test API offline'),
    );
    vi.mocked(getAuth).mockResolvedValue({
      id: 'owner',
      accessToken: 'test-token',
      primaryMembershipId: 'membership',
    } as NonNullable<Awaited<ReturnType<typeof getAuth>>>);
  });

  it('rejects viewers before making a request to create a goal', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    expect(
      await submit({ source: 'system', type: 'rolling_kd' }),
    ).toMatchObject({ init: { status: 403 } });
    expect(createCharacterGoal).not.toHaveBeenCalled();
  });

  it('adopts the current server suggestion without copying a client target', async () => {
    await submit({ source: 'system', type: 'rolling_kd', target: '99' });
    expect(createCharacterGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { userId: 'owner', characterId: 'hunter' },
        body: { source: 'system', type: 'rolling_kd' },
      }),
    );
  });

  it.each([
    { target: '101', window: '20' },
    { target: '0', window: '20' },
    { target: '60', window: '51' },
    { target: '60', window: '20.5' },
  ])('rejects invalid custom values %j', async (fields) => {
    expect(
      await submit({
        source: 'user',
        type: 'rolling_win_rate',
        ...fields,
      }),
    ).toMatchObject({ init: { status: 400 } });
    expect(createCharacterGoal).not.toHaveBeenCalled();
  });

  it('converts a custom win-rate percentage to a fraction', async () => {
    await submit({
      source: 'user',
      type: 'rolling_win_rate',
      target: '62.5',
      window: '30',
    });
    expect(createCharacterGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          source: 'user',
          type: 'rolling_win_rate',
          target: 0.625,
          window: 30,
        },
      }),
    );
  });

  it('returns inline feedback when the transport resolves without a response', async () => {
    vi.mocked(createCharacterGoal).mockResolvedValueOnce(lostResponse);
    expect(
      await submit({ source: 'system', type: 'rolling_kd' }),
    ).toMatchObject({
      init: { status: 502 },
      data: { error: expect.stringContaining('Could not confirm') },
    });
    expect(listCharacterGoals).toHaveBeenCalledTimes(2);
  });

  it('reconciles a committed goal when the create response is lost', async () => {
    vi.mocked(createCharacterGoal).mockResolvedValueOnce(lostResponse);
    vi.mocked(listCharacterGoals)
      .mockResolvedValueOnce(goalList())
      .mockResolvedValueOnce(goalList([savedGoal]));
    expect(await submit({ source: 'system', type: 'rolling_kd' })).toEqual({
      created: true,
    });
    expect(createCharacterGoal).toHaveBeenCalledTimes(1);
  });

  it('checks the goal list again before retrying an ambiguous submission', async () => {
    vi.mocked(createCharacterGoal).mockResolvedValueOnce(lostResponse);
    const fields = { source: 'system', type: 'rolling_kd' };
    expect(await submit(fields)).toMatchObject({ init: { status: 502 } });
    vi.mocked(listCharacterGoals).mockResolvedValueOnce(goalList([savedGoal]));
    expect(await submit(fields)).toEqual({ created: true });
    expect(createCharacterGoal).toHaveBeenCalledTimes(1);
  });
});
