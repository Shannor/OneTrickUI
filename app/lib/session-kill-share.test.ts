import { describe, expect, it } from 'vitest';
import { makeSessionMatch } from '~/test/session-fixtures';

import {
  getSessionMatchKillBreakdown,
  getSessionSummaryKillBreakdown,
} from './session-kill-share';

describe('getSessionSummaryKillBreakdown', () => {
  it('splits displayed weapons, remaining weapons, and abilities', () => {
    const topWeapons = [{ name: 'Jade Rabbit', kills: 30, precisionKills: 18 }];
    expect(
      getSessionSummaryKillBreakdown({
        kills: 100,
        weaponKills: 70,
        topWeapons,
      }),
    ).toEqual({
      totalKills: 100,
      weapons: topWeapons,
      otherWeaponKills: 40,
      abilityKills: 30,
    });
  });

  it('keeps unknown totals distinct from zero weapon kills', () => {
    expect(
      getSessionSummaryKillBreakdown({
        kills: 10,
        topWeapons: [{ name: 'Rose', kills: 3 }],
      }),
    ).toMatchObject({
      totalKills: 10,
      otherWeaponKills: 0,
      abilityKills: undefined,
    });
    expect(getSessionSummaryKillBreakdown({ kills: 10 })).toBeUndefined();
    expect(
      getSessionSummaryKillBreakdown({ kills: 10, weaponKills: 0 }),
    ).toMatchObject({ abilityKills: 10, weapons: [] });
  });

  it('clamps divergent totals and hides the breakdown when there were no kills', () => {
    expect(
      getSessionSummaryKillBreakdown({ kills: 10, weaponKills: 12 }),
    ).toMatchObject({ abilityKills: 0 });
    expect(
      getSessionSummaryKillBreakdown({ kills: 0, weaponKills: 0 }),
    ).toBeUndefined();
  });
});

describe('getSessionMatchKillBreakdown', () => {
  it('keeps weapon kills without an item hash out of the ability total', () => {
    expect(
      getSessionMatchKillBreakdown([
        makeSessionMatch({
          kills: 10,
          weaponKills: {},
          unattributedWeaponKills: 8,
        }),
      ]),
    ).toEqual({
      totalKills: 10,
      weapons: [],
      otherWeaponKills: 8,
      abilityKills: 2,
    });
  });

  it('does not present exact ability totals while a match is missing weapon data', () => {
    const first = makeSessionMatch({ kills: 10, weaponKills: { '1': 8 } });
    const pending = makeSessionMatch({ kills: 5, weaponKills: undefined });
    expect(getSessionMatchKillBreakdown([first, pending])).toBeUndefined();
    expect(
      getSessionMatchKillBreakdown([first, { ...pending, weaponKills: {} }]),
    ).toMatchObject({ totalKills: 15, abilityKills: 7 });
  });

  it('combines the same item hash, orders weapons by kills, and skips unprocessed matches', () => {
    const matches = [
      makeSessionMatch({
        kills: 10,
        weaponKills: { '1': 4, '2': 5 },
        precisionKills: { '1': 2, '2': 3 },
      }),
      makeSessionMatch({
        kills: 12,
        weaponKills: { '1': 10 },
        precisionKills: { '1': 1 },
      }),
      makeSessionMatch({ kills: 5 }),
      makeSessionMatch({ hasPerformance: false, kills: 100 }),
      makeSessionMatch({ period: new Date(NaN), kills: 100 }),
    ];

    expect(
      getSessionMatchKillBreakdown(matches, {
        '1': { name: 'Rose', tierType: 5 },
        '2': { name: 'The Jade Rabbit', tierType: 6 },
      }),
    ).toEqual({
      totalKills: 27,
      abilityKills: 8,
      otherWeaponKills: 0,
      weapons: [
        {
          itemHash: '1',
          name: 'Rose',
          tierType: 5,
          kills: 14,
          precisionKills: 3,
        },
        {
          itemHash: '2',
          name: 'The Jade Rabbit',
          tierType: 6,
          kills: 5,
          precisionKills: 3,
        },
      ],
    });
  });

  it('distinguishes a completed match with zero kills from missing match tallies', () => {
    expect(
      getSessionMatchKillBreakdown([makeSessionMatch({ kills: 0 })]),
    ).toMatchObject({ totalKills: 0, weapons: [] });
    expect(
      getSessionMatchKillBreakdown([
        makeSessionMatch({ hasPerformance: false }),
      ]),
    ).toBeUndefined();
  });

  it('uses a full-session summary only when supplied and its kill count matches', () => {
    const { weaponKills: _weaponKills, ...legacyMatch } = makeSessionMatch({
      kills: 12,
    });
    const summary = { kills: 12, topWeapons: [{ name: 'Rose', kills: 9 }] };

    expect(getSessionMatchKillBreakdown([legacyMatch])).toBeUndefined();
    expect(
      getSessionMatchKillBreakdown([legacyMatch], undefined, {
        ...summary,
        kills: 14,
      }),
    ).toBeUndefined();
    expect(
      getSessionMatchKillBreakdown([legacyMatch], undefined, summary),
    ).toMatchObject({
      totalKills: 12,
      weapons: summary.topWeapons,
      abilityKills: undefined,
    });
  });
});
