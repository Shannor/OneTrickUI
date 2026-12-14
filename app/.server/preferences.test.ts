import { describe, expect, it, vi } from 'vitest';

import {
  MAX_PREFERENCES_COOKIE_BYTES,
  getPreferences,
  setPreferences,
} from './preferences';

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({
    set: vi.fn(),
  }),
}));

describe('preferences cookie bounds', () => {
  it('trims oldest fireteam entries so Set-Cookie stays within MAX_PREFERENCES_COOKIE_BYTES while preserving newest entries', async () => {
    const oversizedFireteam: Record<string, string> = {};
    for (let i = 1; i <= 120; i += 1) {
      oversizedFireteam[`TTXWDT9pzDEA0XiO${String(i).padStart(4, '0')}`] =
        `230584300926151${String(i).padStart(4, '0')}`;
    }

    const writeRequest = new Request('http://localhost/fireteam');
    const { headers } = await setPreferences(writeRequest, {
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
    });

    const setCookieHeader = headers['Set-Cookie'];
    expect(Buffer.byteLength(setCookieHeader, 'utf8')).toBeLessThanOrEqual(
      MAX_PREFERENCES_COOKIE_BYTES,
    );

    const cookiePair = setCookieHeader.split(';', 1)[0] ?? '';
    const readRequest = new Request('http://localhost/fireteam', {
      headers: { Cookie: cookiePair },
    });
    const roundTripped = await getPreferences(readRequest);

    expect(roundTripped.character?.id).toBe('2305843009261519028');
    expect(roundTripped.fireteam?.['TTXWDT9pzDEA0XiO0120']).toBe(
      '2305843009261510120',
    );
    expect(roundTripped.fireteam?.['TTXWDT9pzDEA0XiO0001']).toBeUndefined();
  });
});
