import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { createCharacterGoal } from '~/api';

import { action } from './create-player-goal';

vi.mock('~/.server/auth', () => ({ getAuth: vi.fn() }));
vi.mock('~/api', () => ({ createCharacterGoal: vi.fn() }));

function submit(fields: Record<string, string>) {
  return action({
    request: new Request('https://example.com/action/goals/owner/hunter', {
      method: 'POST',
      body: new URLSearchParams(fields),
    }),
    params: { userId: 'owner', characterId: 'hunter' },
  } as Parameters<typeof action>[0]);
}

describe('create player goal action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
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
});
