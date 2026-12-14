import { RouterContextProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logout } from '~/.server/auth';

import { action } from './logout';

vi.mock('~/.server/auth', () => ({
  logout: vi.fn(),
}));

function makeArgs(request: Request) {
  return {
    request,
    params: {},
    context: new RouterContextProvider(),
    url: new URL(request.url),
    pattern: '/action/logout',
  } as unknown as Parameters<typeof action>[0];
}

describe('logout action', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delegates to logout and returns its redirect response', async () => {
    const logoutResponse = new Response(null, {
      status: 302,
      headers: {
        Location: '/',
        'Set-Cookie': '__auth_session=; Max-Age=0',
      },
    });
    vi.mocked(logout).mockResolvedValueOnce(logoutResponse);

    const request = new Request('https://d2onetrick.com/action/logout', {
      method: 'POST',
    });
    const result = await action(makeArgs(request));

    expect(logout).toHaveBeenCalledWith(request);
    expect(result).toBe(logoutResponse);
  });

  it('catches errors thrown by logout and returns an error payload', async () => {
    vi.mocked(logout).mockRejectedValueOnce(new Error('cookie store failure'));

    const request = new Request('https://d2onetrick.com/action/logout', {
      method: 'POST',
    });
    const result = await action(makeArgs(request));

    expect(result).toEqual({ error: 'cannot log out ' });
  });
});
