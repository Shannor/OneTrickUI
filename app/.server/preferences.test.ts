import { describe, expect, it } from 'vitest';

import { getPreferences, setPreferences } from './preferences';

describe('preferences session server module', () => {
  it('sanitizes BigInt properties when setting preferences without throwing', async () => {
    const request = new Request('http://localhost/', {
      headers: {
        Cookie: '',
      },
    });

    const result = await setPreferences(request, {
      character: {
        id: 'char-1',
        light: BigInt(2020),
        class: 'Hunter',
      },
    });

    expect(result.headers['Set-Cookie']).toBeDefined();
    expect(result.headers['Set-Cookie']).toContain('__preferences_session=');
  });

  it('retrieves character and profile preferences safely from cookie header', async () => {
    const setReq = new Request('http://localhost/', {
      headers: { Cookie: '' },
    });
    const { headers } = await setPreferences(setReq, {
      character: {
        id: 'char-456',
        class: 'Warlock',
        light: BigInt(2015),
      },
      profile: {
        id: 'user-123',
        membershipId: 'mem-123',
        displayName: 'Guardian',
        uniqueName: 'Guardian#1234',
      },
    });

    const cookieHeader = headers['Set-Cookie'];
    const getReq = new Request('http://localhost/', {
      headers: {
        Cookie: cookieHeader.split(';')[0],
      },
    });

    const prefs = await getPreferences(getReq);
    expect(prefs.character?.id).toBe('char-456');
    expect(prefs.profile?.id).toBe('user-123');
  });
});
