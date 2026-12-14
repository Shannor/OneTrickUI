import { RouterContextProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { themeSessionResolver } from '~/.server/sessions';

import { action } from './set-theme';

function makeArgs(request: Request) {
  return {
    request,
    params: {},
    context: new RouterContextProvider(),
    url: new URL(request.url),
    pattern: '/action/set-theme',
  } as unknown as Parameters<typeof action>[0];
}

describe('set-theme action', () => {
  it('commits a valid theme into the theme session cookie', async () => {
    const request = new Request('https://d2onetrick.com/action/set-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: 'dark' }),
    });

    const response = (await action(makeArgs(request))) as Response;

    expect(response.status).toBe(200);
    const setCookie = response.headers.get('Set-Cookie');
    expect(setCookie).toMatch(/^__remix-themes=/);

    const resolved = await themeSessionResolver(
      new Request('https://d2onetrick.com/', {
        headers: { Cookie: setCookie!.split(';')[0] },
      }),
    );
    expect(resolved.getTheme()).toBe('dark');
  });

  it('clears the theme cookie when theme is null', async () => {
    const request = new Request('https://d2onetrick.com/action/set-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: null }),
    });

    const response = (await action(makeArgs(request))) as Response;

    expect(response.status).toBe(200);
    const setCookie = response.headers.get('Set-Cookie');
    expect(setCookie).toMatch(/^__remix-themes=;/);
    expect(setCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  });

  it('rejects invalid theme values without setting a cookie', async () => {
    const request = new Request('https://d2onetrick.com/action/set-theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: 'neon-rainbow' }),
    });

    const response = (await action(makeArgs(request))) as Response;

    expect(response.headers.get('Set-Cookie')).toBeNull();
    await expect(response.json()).resolves.toMatchObject({
      success: false,
    });
  });
});
