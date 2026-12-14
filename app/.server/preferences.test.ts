import { describe, expect, it } from 'vitest';

import {
  MAX_PREFERENCES_COOKIE_BYTES,
  getPreferences,
  setPreferences,
} from './preferences';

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
        // SAFETY: Testing BigInt handling in character preferences
        light: BigInt(2020) as unknown as bigint,
        class: 'Hunter',
      },
      fireteam: {
        'user-1': 'char-1',
      },
    });

    expect(result.headers['Set-Cookie']).toBeDefined();
    expect(result.headers['Set-Cookie']).toContain('__preferences_session=');
  });

  it('retrieves preferences safely from cookie header', async () => {
    const setReq = new Request('http://localhost/', {
      headers: { Cookie: '' },
    });
    const { headers } = await setPreferences(setReq, {
      fireteam: {
        'user-123': 'char-456',
      },
    });

    const cookieHeader = headers['Set-Cookie'];
    const getReq = new Request('http://localhost/', {
      headers: {
        Cookie: cookieHeader.split(';')[0],
      },
    });

    const prefs = await getPreferences(getReq);
    expect(prefs.fireteam).toEqual({
      'user-123': 'char-456',
    });
  });

  it('trims oldest fireteam entries so Set-Cookie stays within MAX_PREFERENCES_COOKIE_BYTES while preserving newest entries', async () => {
    const oversizedFireteam: Record<string, string> = {};
    for (let i = 1; i <= 120; i += 1) {
      oversizedFireteam[`TTXWDT9pzDEA0XiO${String(i).padStart(4, '0')}`] =
        `230584300926151${String(i).padStart(4, '0')}`;
    }

    const { headers } = await setPreferences(
      new Request('http://localhost/', { headers: { Cookie: '' } }),
      {
        character: {
          id: '2305843009261519028',
          class: 'Hunter',
          race: 'Human',
          light: BigInt(548),
          currentTitle: 'Iron Lord',
          emblemURL:
            'https://www.bungie.net/common/destiny2_content/icons/7c931d6e23ec89ef8579d83df85e752b.jpg',
          emblemBackgroundURL:
            'https://www.bungie.net/common/destiny2_content/icons/24dc9c0554fbf82515ea988c80fe2656.jpg',
          emblemColor: { red: 0, green: 0, blue: 10, alpha: 255 },
        },
        fireteam: oversizedFireteam,
      },
    );

    const cookieHeader = headers['Set-Cookie'];
    expect(Buffer.byteLength(cookieHeader, 'utf8')).toBeLessThanOrEqual(
      MAX_PREFERENCES_COOKIE_BYTES,
    );

    const roundTripped = await getPreferences(
      new Request('http://localhost/', {
        headers: { Cookie: cookieHeader.split(';')[0] },
      }),
    );

    expect(roundTripped.character?.id).toBe('2305843009261519028');
    expect(roundTripped.fireteam?.['TTXWDT9pzDEA0XiO0120']).toBe(
      '2305843009261510120',
    );
    expect(roundTripped.fireteam?.['TTXWDT9pzDEA0XiO0001']).toBeUndefined();
  });
});
