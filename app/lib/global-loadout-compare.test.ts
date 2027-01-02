import { describe, expect, it } from 'vitest';

import {
  getCompareOrigin,
  toggleComparedBuild,
} from './global-loadout-compare';

const character = '/profile/owner/c/hunter';

describe('loadout comparison tray', () => {
  it('allows removing a build from a full tray and adding another at the end', () => {
    const full = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];
    expect(toggleComparedBuild(full, { id: 'four' })).toBe(full);
    const two = toggleComparedBuild(full, { id: 'two' });
    expect(toggleComparedBuild(two, { id: 'four' })).toEqual([
      { id: 'one' },
      { id: 'three' },
      { id: 'four' },
    ]);
  });

  it.each([
    'https://other.example/profile/owner/c/hunter/metrics',
    `https://d2onetrick.com${character}`,
    `//d2onetrick.com${character}`,
    '/profile/owner/c/warlock/metrics',
    `${character}/../warlock/metrics`,
    `${character}/loadouts/compare/`,
    `${character}/loadouts/COMPARE`,
  ])('returns to the library for an invalid origin %s', (origin) => {
    expect(getCompareOrigin(origin, character, [])).toEqual({
      href: `${character}/loadouts`,
      label: 'Loadouts',
    });
  });

  it.each(['?view=all', '#matches', '?view=all#matches'])(
    'returns to Overview with the original URL suffix %s',
    (suffix) => {
      const href = `${character}${suffix}`;
      expect(getCompareOrigin(href, character, [])).toEqual({
        href,
        label: 'Overview',
      });
    },
  );

  it('preserves the exact origin including encoding and hash', () => {
    const href = `${character}/metrics?mode=trials&map=Banner%20Fall#matches`;
    expect(getCompareOrigin(href, character, ['one', 'two'])).toEqual({
      href,
      label: 'Metrics',
    });
  });

  it.each([
    ['/activities/match-1', 'Match'],
    ['/sessions/session-1/activities/match-1', 'Match'],
    ['/sessions/session-1/loadouts', 'Session'],
  ])('returns to the exact session or match origin %s', (path, label) => {
    const href = `${character}${path}?map=Banner%20Fall#scoreboard`;
    expect(getCompareOrigin(href, character, ['one', 'two'])).toEqual({
      href,
      label,
    });
  });

  it('links directly back to Similar Loadouts with the original query and hash', () => {
    const href = `${character}/loadouts/one/similar?mode=trials#candidates`;
    expect(getCompareOrigin(href, character, ['one', 'two'])).toEqual({
      href,
      label: 'Similar Loadouts',
    });
  });
});
