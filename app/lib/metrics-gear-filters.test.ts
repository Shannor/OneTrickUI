import { describe, expect, it } from 'vitest';
import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { parseGearFilters, validateGearFilters } from '~/lib/gear-filters';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
} from '~/test/telemetry-fixtures';

import {
  buildTelemetryKillBreakdown,
  extractMetricsGearFilterOptions,
  filterTelemetryMatchesByGear,
  getScopedMetricsGearFilterOptions,
} from './metrics-gear-filters';

function weapon(
  itemHash: bigint,
  name: string,
  itemTypeDisplayName: string,
  tierType: number,
  bucketHash?: bigint,
  icon = `/img/${String(itemHash)}.png`,
): TelemetryWeaponSummary {
  return {
    itemHash,
    name,
    icon,
    bucketHash,
    itemTypeDisplayName,
    tierType,
  };
}

const COMPACT_DEFENDER = weapon(
  1001n,
  'Compact Defender',
  'Sidearm',
  5,
  2465295065n,
);
const ACE_OF_SPADES = weapon(
  1002n,
  'Ace of Spades',
  'Hand Cannon',
  6,
  1498876634n,
);
const MATADOR_64 = weapon(1003n, 'Matador 64', 'Shotgun', 5, 2465295065n);
const JADE_RABBIT = weapon(
  1004n,
  'The Jade Rabbit',
  'Scout Rifle',
  6,
  1498876634n,
);
const CATAPHRACT = weapon(
  1005n,
  'Cataphract GL3',
  'Grenade Launcher',
  5,
  953998645n,
);
const ROSE = weapon(1006n, 'Rose', 'Hand Cannon', 5, 1498876634n);
const RAT_KING = weapon(1007n, 'Rat King', 'Sidearm', 6, 1498876634n);
const ICE_BREAKER = weapon(
  1008n,
  'Ice Breaker',
  'Sniper Rifle',
  6,
  2465295065n,
);

const STOMPEES = {
  itemHash: 2001n,
  name: 'St0mp-EE5',
  icon: '/img/stompees.png',
  bucketHash: 20886954n,
  itemTypeDisplayName: 'Leg Armor',
  tierType: 6,
};

const WORMSHUSK = {
  itemHash: 2002n,
  name: 'Wormhusk Crown',
  icon: '/img/wormhusk.png',
  bucketHash: 3448274439n,
  itemTypeDisplayName: 'Helmet',
  tierType: 6,
};

const EMPTY_FILTER = {
  kinetic: '',
  kineticType: '',
  energy: '',
  energyType: '',
  power: '',
  powerType: '',
  intrinsicFrame: '',
  exoticArmor: '',
  traitPerk: '',
  weaponRoll: '',
};

it('scopes frames to the same equipped weapon as the selected type', () => {
  const adaptive = { hash: 601n, name: 'Adaptive Frame' };
  const precision = { hash: 602n, name: 'Precision Frame' };
  const precisionHandCannon = weapon(
    1010n,
    'Precision Hand Cannon',
    'Hand Cannon',
    5,
  );
  const snapshots = {
    rose: makeTelemetrySnapshotSummary({
      kinetic: ROSE,
      energy: { ...MATADOR_64, intrinsicFrame: precision },
    }),
    original: makeTelemetrySnapshotSummary({
      kinetic: { ...ROSE, intrinsicFrame: adaptive },
    }),
    precision: makeTelemetrySnapshotSummary({
      kinetic: { ...precisionHandCannon, intrinsicFrame: precision },
      energy: { ...MATADOR_64, intrinsicFrame: precision },
    }),
  };
  const weapons = {
    [String(ROSE.itemHash)]: { ...ROSE, intrinsicFrame: adaptive },
  };
  const matches = [
    makeTelemetryMatch({ activityId: 'rose', snapshotId: 'rose' }),
    makeTelemetryMatch({
      activityId: 'original',
      snapshotId: 'precision',
      originalSnapshotId: 'original',
    }),
    makeTelemetryMatch({ activityId: 'precision', snapshotId: 'precision' }),
    makeTelemetryMatch({
      activityId: 'kill-only',
      snapshotConfidence: 'noMatch',
      weaponKills: { [String(ROSE.itemHash)]: 4 },
    }),
  ];
  const all = extractMetricsGearFilterOptions(matches, snapshots, weapons);
  expect(all.intrinsicFrames).toEqual([
    expect.objectContaining({ hash: '602', matchCount: 3 }),
    expect.objectContaining({ hash: '601', matchCount: 2 }),
  ]);

  const standalone = { ...EMPTY_FILTER, intrinsicFrame: '602' };
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, standalone).map(
      ({ activityId }) => activityId,
    ),
  ).toEqual(['rose', 'original', 'precision']);

  const filters = { ...standalone, kineticType: 'Hand Cannon' };
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, filters),
  ).toEqual([matches[2]]);

  expect(
    getScopedMetricsGearFilterOptions(
      matches,
      snapshots,
      weapons,
      standalone,
      all,
    ).kinetic.weaponTypes,
  ).toEqual([{ name: 'Hand Cannon', matchCount: 1 }]);

  expect(
    getScopedMetricsGearFilterOptions(matches, snapshots, weapons, filters, all)
      .energy.weaponTypes,
  ).toEqual([{ name: 'Shotgun', matchCount: 3 }]);

  const slotFilters = {
    ...EMPTY_FILTER,
    kineticType: 'Hand Cannon',
    kineticFrame: '601',
    energyFrame: '602',
  };
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, slotFilters),
  ).toEqual([matches[0], matches[1]]);
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, {
      ...slotFilters,
      energyFrame: '601',
    }),
  ).toEqual([]);
  expect(
    getScopedMetricsGearFilterOptions(
      matches,
      snapshots,
      weapons,
      slotFilters,
      all,
    ).kinetic.frames.map(({ hash, matchCount }) => [hash, matchCount]),
  ).toEqual([
    ['601', 2],
    ['602', 1],
  ]);
  const scoped = getScopedMetricsGearFilterOptions(
    matches,
    snapshots,
    weapons,
    filters,
    all,
  );
  expect(scoped.intrinsicFrames).toEqual([
    expect.objectContaining({
      hash: '601',
      matchCount: 2,
      weaponNames: new Set(['Rose']),
    }),
    expect.objectContaining({
      hash: '602',
      matchCount: 1,
      weaponNames: new Set(['Precision Hand Cannon']),
    }),
  ]);

  const window = matches.slice(0, 1);
  const windowOptions = extractMetricsGearFilterOptions(
    window,
    snapshots,
    weapons,
  );
  expect(
    getScopedMetricsGearFilterOptions(
      window,
      snapshots,
      weapons,
      filters,
      windowOptions,
      all,
    ).intrinsicFrames,
  ).toEqual([
    expect.objectContaining({ hash: '601', matchCount: 1 }),
    expect.objectContaining({
      hash: '602',
      matchCount: 0,
      weaponNames: new Set(),
    }),
  ]);
});

it('keeps exotic weapons selectable by name while rejecting their intrinsic perks as frames', () => {
  const mementoMori = { hash: 647617635n, name: 'Memento Mori' };
  const ace = { ...ACE_OF_SPADES, intrinsicFrame: mementoMori };
  const unknown = {
    ...weapon(1010n, 'Unclassified weapon', 'Hand Cannon', 0),
    intrinsicFrame: { hash: 601n, name: 'Adaptive Frame' },
  };
  const snapshots = {
    ace: makeTelemetrySnapshotSummary({ kinetic: ace }),
    sparse: makeTelemetrySnapshotSummary({ kinetic: { ...ace, tierType: 0 } }),
    unknown: makeTelemetrySnapshotSummary({ kinetic: unknown }),
  };
  const weapons = { [String(ace.itemHash)]: ace };
  const matches = Object.keys(snapshots).map((snapshotId) =>
    makeTelemetryMatch({ activityId: snapshotId, snapshotId }),
  );
  const options = extractMetricsGearFilterOptions(matches, snapshots, weapons);

  expect(options.kinetic.frames).toEqual([]);
  expect(options.intrinsicFrames).toEqual([]);
  const parsed = validateGearFilters(
    parseGearFilters(
      new URLSearchParams('kinetic=1002&kineticFrame=647617635'),
    ),
    options,
  );
  expect(parsed.kinetic).toBe('1002');
  expect(parsed.kineticFrame).toBeUndefined();
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, {
      ...EMPTY_FILTER,
      kinetic: '1002',
    }),
  ).toEqual(matches.slice(0, 2));
  expect(
    filterTelemetryMatchesByGear(matches, snapshots, weapons, {
      ...EMPTY_FILTER,
      kineticFrame: '647617635',
    }),
  ).toEqual([]);
});

const TRUTH = weapon(1009n, 'Truth', 'Rocket Launcher', 6, 953998645n);

const SNAPSHOTS: Record<string, TelemetrySnapshotSummary> = {
  'snap-scout-shotgun': {
    id: 'snap-scout-shotgun',
    name: 'Jade + Matador',
    isFocused: false,
    kinetic: JADE_RABBIT,
    energy: MATADOR_64,
    power: CATAPHRACT,
    exoticArmor: STOMPEES,
  },
  'snap-merged-target': {
    id: 'snap-merged-target',
    name: 'Ace + Compact',
    isFocused: false,
    kinetic: ACE_OF_SPADES,
    energy: COMPACT_DEFENDER,
    power: CATAPHRACT,
    exoticArmor: STOMPEES,
  },
  'snap-pre-merge-wormhusk': {
    id: 'snap-pre-merge-wormhusk',
    name: 'Ace + Compact (Wormhusk)',
    isFocused: false,
    kinetic: ACE_OF_SPADES,
    energy: COMPACT_DEFENDER,
    power: CATAPHRACT,
    exoticArmor: WORMSHUSK,
  },
  'snap-partial-override': {
    id: 'snap-partial-override',
    name: 'Pre-merge Override Only',
    isFocused: false,
    power: TRUTH,
    exoticArmor: WORMSHUSK,
  },
  'snap-rat-matador': {
    id: 'snap-rat-matador',
    name: 'Rat King + Matador',
    isFocused: false,
    kinetic: RAT_KING,
    energy: MATADOR_64,
    exoticArmor: STOMPEES,
  },
  'snap-rat-icebreaker': {
    id: 'snap-rat-icebreaker',
    name: 'Rat King + Ice Breaker',
    isFocused: false,
    kinetic: RAT_KING,
    energy: ICE_BREAKER,
    exoticArmor: WORMSHUSK,
  },
};

const WEAPONS_MAP: Record<string, TelemetryWeaponSummary> = {
  '1001': COMPACT_DEFENDER,
  '1002': ACE_OF_SPADES,
  '1003': MATADOR_64,
  '1004': JADE_RABBIT,
  '1005': CATAPHRACT,
  '1006': ROSE,
  '1007': RAT_KING,
  '1008': ICE_BREAKER,
  '1009': TRUTH,
};

function makeMatch(overrides: Partial<TelemetryMatch> = {}): TelemetryMatch {
  return {
    activityId: 'act-1',
    period: new Date('2026-10-01T12:00:00Z'),
    location: 'Javelin-4',
    activity: 'Trials of Osiris',
    estimatedGameMode: 'trials',
    kills: 15,
    deaths: 8,
    assists: 4,
    won: true,
    snapshotConfidence: 'high',
    ...overrides,
  };
}

describe('metrics-gear-filters', () => {
  describe('filterTelemetryMatchesByGear', () => {
    it('includes a match under the "Had It Equipped" rule even when the selected weapon recorded 0 kills', () => {
      const matches = [
        makeMatch({
          activityId: 'act-zero-shotgun-kills',
          snapshotId: 'snap-scout-shotgun',
          kills: 14,
          weaponKills: { '1004': 11 }, // Only Jade Rabbit got kills; Matador 64 had 0 kills
        }),
        makeMatch({
          activityId: 'act-ace-only',
          snapshotId: 'snap-merged-target',
          kills: 12,
          weaponKills: { '1002': 9 },
        }),
      ];

      const byEnergyWeapon = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, energy: '1003' },
      );
      expect(byEnergyWeapon.map((m) => m.activityId)).toEqual([
        'act-zero-shotgun-kills',
      ]);

      const byEnergyType = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, energyType: 'Shotgun' },
      );
      expect(byEnergyType.map((m) => m.activityId)).toEqual([
        'act-zero-shotgun-kills',
      ]);

      // Power weapon with 0 kills still matches under "Had It Equipped"
      const byPowerWeapon = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, power: '1005' },
      );
      expect(byPowerWeapon.map((m) => m.activityId)).toEqual([
        'act-zero-shotgun-kills',
        'act-ace-only',
      ]);

      const byPowerType = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, powerType: 'Grenade Launcher' },
      );
      expect(byPowerType.map((m) => m.activityId)).toEqual([
        'act-zero-shotgun-kills',
        'act-ace-only',
      ]);
    });

    it('falls back to match.weaponKills for un-snapshotted matches or invalid snapshot links using bucketHash slots', () => {
      const matches = [
        makeMatch({
          activityId: 'act-unsnapshotted-rose',
          snapshotId: undefined,
          snapshotConfidence: undefined,
          weaponKills: { '1006': 8, '1003': 3, '1009': 2 },
        }),
        makeMatch({
          activityId: 'act-nomatch-confidence',
          snapshotId: 'snap-scout-shotgun',
          snapshotConfidence: 'noMatch',
          weaponKills: { '1006': 5 },
        }),
        makeMatch({
          activityId: 'act-unsnapshotted-empty',
          snapshotId: undefined,
          snapshotConfidence: undefined,
          weaponKills: undefined,
        }),
      ];

      const roseMatches = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kinetic: '1006' },
      );
      expect(roseMatches.map((m) => m.activityId)).toEqual([
        'act-unsnapshotted-rose',
        'act-nomatch-confidence',
      ]);

      const roseWithMatador = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kineticType: 'Hand Cannon', energy: '1003' },
      );
      expect(roseWithMatador.map((m) => m.activityId)).toEqual([
        'act-unsnapshotted-rose',
      ]);

      const powerFallback = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, power: '1009' },
      );
      expect(powerFallback.map((m) => m.activityId)).toEqual([
        'act-unsnapshotted-rose',
      ]);
    });

    it('preserves Kinetic and Energy from snapshotId when originalSnapshotId only carries Exotic Armor and Power overrides', () => {
      const matches = [
        makeMatch({
          activityId: 'act-partial-merge',
          snapshotId: 'snap-merged-target',
          originalSnapshotId: 'snap-partial-override',
        }),
      ];

      // Kinetic & Energy come from snap-merged-target; Power & Exotic Armor come from snap-partial-override
      expect(
        filterTelemetryMatchesByGear(matches, SNAPSHOTS, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1002',
          energy: '1001',
          power: '1009',
          exoticArmor: '2002',
        }).map((m) => m.activityId),
      ).toEqual(['act-partial-merge']);

      // Should NOT match the merged target's post-merge Power (Cataphract) or Exotic (St0mp-EE5)
      expect(
        filterTelemetryMatchesByGear(matches, SNAPSHOTS, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          power: '1005',
        }),
      ).toEqual([]);
      expect(
        filterTelemetryMatchesByGear(matches, SNAPSHOTS, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          exoticArmor: '2001',
        }),
      ).toEqual([]);
    });

    it('evaluates Exotic Armor against originalSnapshotId when present and falls back to snapshotId', () => {
      const matches = [
        makeMatch({
          activityId: 'act-merged-wormhusk',
          snapshotId: 'snap-merged-target',
          originalSnapshotId: 'snap-pre-merge-wormhusk',
        }),
        makeMatch({
          activityId: 'act-direct-stompees',
          snapshotId: 'snap-merged-target',
        }),
        makeMatch({
          activityId: 'act-missing-original',
          snapshotId: 'snap-merged-target',
          originalSnapshotId: 'snap-deleted',
        }),
      ];

      const wormhuskMatches = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, exoticArmor: '2002' },
      );
      expect(wormhuskMatches.map((m) => m.activityId)).toEqual([
        'act-merged-wormhusk',
      ]);

      const stompeesMatches = filterTelemetryMatchesByGear(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, exoticArmor: '2001' },
      );
      expect(stompeesMatches.map((m) => m.activityId)).toEqual([
        'act-direct-stompees',
        'act-missing-original',
      ]);
    });

    it('pairs a Kinetic weapon with different Energy weapons and Exotic Armor independently', () => {
      const matches = [
        makeMatch({
          activityId: 'act-rat-matador',
          snapshotId: 'snap-rat-matador',
        }),
        makeMatch({
          activityId: 'act-rat-icebreaker',
          snapshotId: 'snap-rat-icebreaker',
        }),
        makeMatch({
          activityId: 'act-ace-compact',
          snapshotId: 'snap-merged-target',
        }),
      ];

      expect(
        filterTelemetryMatchesByGear(matches, SNAPSHOTS, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1007',
          energy: '1008',
        }).map((m) => m.activityId),
      ).toEqual(['act-rat-icebreaker']);

      expect(
        filterTelemetryMatchesByGear(matches, SNAPSHOTS, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1007',
          energyType: 'Shotgun',
          exoticArmor: '2001',
        }).map((m) => m.activityId),
      ).toEqual(['act-rat-matador']);
    });
  });

  describe('extractMetricsGearFilterOptions, getScopedMetricsGearFilterOptions, and parseGearFilters', () => {
    it('separates Kinetic and Energy options, enforces per-slot exclusivity, and cross-narrows paired facets', () => {
      const matches = [
        makeMatch({
          activityId: 'm1',
          snapshotId: 'snap-rat-matador',
        }),
        makeMatch({
          activityId: 'm2',
          snapshotId: 'snap-rat-icebreaker',
        }),
        makeMatch({
          activityId: 'm3',
          snapshotId: 'snap-merged-target',
          originalSnapshotId: 'snap-pre-merge-wormhusk',
        }),
        makeMatch({
          activityId: 'm4',
          snapshotId: undefined,
          snapshotConfidence: undefined,
          weaponKills: { '1006': 12 },
        }),
      ];

      const allOptions = extractMetricsGearFilterOptions(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
      );

      expect(
        allOptions.kinetic.weapons.map((w) => ({
          hash: w.itemHash,
          count: w.matchCount,
        })),
      ).toEqual([
        { hash: '1007', count: 2 }, // Rat King
        { hash: '1006', count: 1 }, // Rose (unsnapshotted fallback)
        { hash: '1002', count: 1 }, // Ace of Spades
      ]);

      expect(allOptions.energy.weapons.map((w) => w.itemHash).sort()).toEqual([
        '1001',
        '1003',
        '1008',
      ]);

      // Selecting Kinetic: Rat King narrows Energy to Matador + Ice Breaker (not Compact Defender)
      // and keeps Kinetic options un-narrowed so the user can still switch Kinetic weapons
      const scopedToRatKing = getScopedMetricsGearFilterOptions(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kinetic: '1007' },
        allOptions,
      );
      expect(
        scopedToRatKing.energy.weapons.map((w) => w.itemHash).sort(),
      ).toEqual(['1003', '1008']);
      expect(
        scopedToRatKing.exoticArmor
          .map((e) => ({ hash: e.itemHash, count: e.matchCount }))
          .sort((a, b) => a.hash.localeCompare(b.hash)),
      ).toEqual([
        { hash: '2001', count: 1 },
        { hash: '2002', count: 1 },
      ]);

      // Selecting Rat King + Ice Breaker narrows Exotic Armor strictly to Wormhusk Crown
      const scopedToRatAndIce = getScopedMetricsGearFilterOptions(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kinetic: '1007', energy: '1008' },
        allOptions,
      );
      expect(
        scopedToRatAndIce.exoticArmor.map((e) => ({
          hash: e.itemHash,
          count: e.matchCount,
        })),
      ).toEqual([{ hash: '2002', count: 1 }]);
      // Energy dropdown still lists both Matador and Ice Breaker (narrowed only by Kinetic, not Energy itself)
      expect(
        scopedToRatAndIce.energy.weapons.map((w) => w.itemHash).sort(),
      ).toEqual(['1003', '1008']);

      // Preserves a selected 0-match bookmarked Exotic Armor so the trigger stays visible
      const scopedWithZeroMatchExotic = getScopedMetricsGearFilterOptions(
        matches,
        SNAPSHOTS,
        WEAPONS_MAP,
        {
          ...EMPTY_FILTER,
          kinetic: '1007',
          energy: '1008',
          exoticArmor: '2001',
        },
        allOptions,
      );
      expect(
        scopedWithZeroMatchExotic.exoticArmor.map((e) => ({
          hash: e.itemHash,
          count: e.matchCount,
        })),
      ).toEqual([
        { hash: '2002', count: 1 },
        { hash: '2001', count: 0 },
      ]);

      // Specific weapon takes precedence over weaponType within each slot
      const parsed = validateGearFilters(
        parseGearFilters(
          new URLSearchParams(
            'kinetic=1007&kineticType=Hand+Cannon&energyType=Shotgun&power=1005&powerType=Rocket+Launcher&exotic=2001',
          ),
        ),
        allOptions,
      );
      expect(parsed).toEqual({
        kinetic: '1007',
        kineticType: '',
        energy: '',
        energyType: 'Shotgun',
        power: '1005',
        powerType: '',
        intrinsicFrame: '',
        exoticArmor: '2001',
        traitPerk: '',
        weaponRoll: '',
      });

      const invalidParsed = validateGearFilters(
        parseGearFilters(
          new URLSearchParams(
            'kinetic=9999&kineticType=Bow&energy=8888&energyType=Trace&power=6666&powerType=Sword&exotic=7777',
          ),
        ),
        allOptions,
      );
      expect(invalidParsed).toEqual(EMPTY_FILTER);
    });
  });

  describe('buildTelemetryKillBreakdown', () => {
    it('computes weapon kill counts, Abilities / Other, and caps overflow into Other Weapons while preserving highlighted weapons', () => {
      const manyWeapons: Record<string, TelemetryWeaponSummary> = {};
      const weaponKills: Record<string, number> = {};
      for (let i = 1; i <= 10; i++) {
        const hash = String(3000 + i);
        manyWeapons[hash] = weapon(
          BigInt(3000 + i),
          `Weapon ${String(i).padStart(2, '0')}`,
          'Hand Cannon',
          i === 1 ? 6 : 5,
          1498876634n,
        );
        weaponKills[hash] = 20 - i; // 19, 18, ..., 10 => sum = 145
      }

      const matches = [
        makeMatch({
          activityId: 'm-many',
          kills: 180,
          weaponKills,
        }),
      ];

      const breakdown = buildTelemetryKillBreakdown(
        matches,
        manyWeapons,
        undefined,
        { highlightedWeaponHashes: ['3009', '3010'], maxWeapons: 5 },
      );

      expect(breakdown).toBeDefined();
      expect(breakdown?.totalKills).toBe(180);
      expect(breakdown?.weapons).toHaveLength(5);
      // Top 3 (19, 18, 17) + highlighted 3009 (11) & 3010 (10) in kill-descending order = 75 visible weapon kills
      expect(breakdown?.weapons.map((w) => w.itemHash)).toEqual([
        '3001',
        '3002',
        '3003',
        '3009',
        '3010',
      ]);
      expect(breakdown?.otherWeaponKills).toBe(145 - 75);
      expect(breakdown?.abilityKills).toBe(180 - 145);
    });

    it('returns undefined when total kills are 0 or weapon telemetry is absent', () => {
      expect(
        buildTelemetryKillBreakdown(
          [makeMatch({ kills: 0, weaponKills: undefined })],
          WEAPONS_MAP,
        ),
      ).toBeUndefined();

      expect(
        buildTelemetryKillBreakdown(
          [makeMatch({ kills: 12, weaponKills: undefined })],
          {},
        ),
      ).toBeUndefined();
    });

    it('shows Abilities / Other for enriched ability-only responses (empty weapons dictionary) while hiding legacy responses without weapon telemetry', () => {
      const enrichedAbilityOnly = buildTelemetryKillBreakdown(
        [makeMatch({ kills: 6, weaponKills: undefined })],
        {},
        undefined,
        { hasWeaponTelemetry: true },
      );

      expect(enrichedAbilityOnly).toEqual({
        totalKills: 6,
        weapons: [],
        otherWeaponKills: 0,
        abilityKills: 6,
      });

      const legacyUnknownAttribution = buildTelemetryKillBreakdown(
        [makeMatch({ kills: 6, weaponKills: undefined })],
        {},
        undefined,
        { hasWeaponTelemetry: false },
      );

      expect(legacyUnknownAttribution).toBeUndefined();
    });
  });

  describe('window-scoped getScopedMetricsGearFilterOptions with fallbackOptions', () => {
    it('counts options from the active window while preserving an active selection at 0 matches', () => {
      const allMatches = [
        makeMatch({ activityId: 'm1', snapshotId: 'snap-merged-target' }),
        makeMatch({ activityId: 'm2', snapshotId: 'snap-merged-target' }),
        makeMatch({ activityId: 'm3', snapshotId: 'snap-scout-shotgun' }),
      ];
      const recentMatches = [allMatches[2]]; // Only Jade Rabbit + Matador in recent window

      const allOptions = extractMetricsGearFilterOptions(
        allMatches,
        SNAPSHOTS,
        WEAPONS_MAP,
      );
      const windowOptions = extractMetricsGearFilterOptions(
        recentMatches,
        SNAPSHOTS,
        WEAPONS_MAP,
      );

      // No gear filter active: only recent window options and counts appear
      const unscoped = getScopedMetricsGearFilterOptions(
        recentMatches,
        SNAPSHOTS,
        WEAPONS_MAP,
        EMPTY_FILTER,
        windowOptions,
        allOptions,
      );
      expect(unscoped.kinetic.weapons.map((w) => [w.name, w.matchCount])).toEqual([
        ['The Jade Rabbit', 1],
      ]);

      // Active filter for Ace of Spades (0 matches in recent window) is preserved at 0 matches
      const withZeroSelected = getScopedMetricsGearFilterOptions(
        recentMatches,
        SNAPSHOTS,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kinetic: '1002' },
        windowOptions,
        allOptions,
      );
      expect(
        withZeroSelected.kinetic.weapons.map((w) => [w.name, w.matchCount]),
      ).toEqual([
        ['The Jade Rabbit', 1],
        ['Ace of Spades', 0],
      ]);
      expect(withZeroSelected.energy.weapons).toEqual([]);
    });
  });

  describe('trait perk and roll filtering (OT-62)', () => {
    const SLIDESHOT = {
      hash: 3161816588n,
      name: 'Slideshot',
      icon: '/perks/slideshot.png',
    };
    const KILL_CLIP = {
      hash: 1015611457n,
      name: 'Kill Clip',
      icon: '/perks/kill-clip.png',
    };
    const OPENING_SHOT = {
      hash: 47981717n,
      name: 'Opening Shot',
      icon: '/perks/opening-shot.png',
    };

    const OPENING_SHOT_ENHANCED = {
      hash: 1370847713n,
      name: 'Opening Shot',
      icon: '/perks/opening-shot-enh.png',
    };

    const perkSnapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-rose-kc': {
        id: 'snap-rose-kc',
        name: 'Rose KC + Matador',
        isFocused: false,
        kinetic: {
          ...ROSE,
          instanceId: 'inst-rose-1',
          traitPerks: [SLIDESHOT, KILL_CLIP],
        },
        energy: {
          ...MATADOR_64,
          instanceId: 'inst-mat-1',
          traitPerks: [OPENING_SHOT],
        },
      },
      'snap-rose-os-original': {
        id: 'snap-rose-os-original',
        name: 'Rose OS (Pre-merge)',
        isFocused: false,
        kinetic: {
          ...ROSE,
          instanceId: 'inst-rose-1',
          traitPerks: [SLIDESHOT, OPENING_SHOT_ENHANCED],
        },
        energy: {
          ...MATADOR_64,
          instanceId: 'inst-mat-1',
          traitPerks: [OPENING_SHOT],
        },
      },
      'snap-ace-mat-slideshot': {
        id: 'snap-ace-mat-slideshot',
        name: 'Ace + Matador Slideshot',
        isFocused: false,
        kinetic: ACE_OF_SPADES,
        energy: {
          ...MATADOR_64,
          instanceId: 'inst-mat-2',
          traitPerks: [SLIDESHOT, OPENING_SHOT],
        },
      },
    };

    const perkMatches = [
      makeMatch({
        activityId: 'm-rose-kc',
        snapshotId: 'snap-rose-kc',
      }),
      makeMatch({
        activityId: 'm-rose-os-merged',
        snapshotId: 'snap-rose-kc',
        originalSnapshotId: 'snap-rose-os-original',
      }),
      makeMatch({
        activityId: 'm-ace-mat-slideshot',
        snapshotId: 'snap-ace-mat-slideshot',
      }),
    ];

    it('preserves pre-merge weapon trait perks via originalSnapshotId, merges base+enhanced perk names, and scopes perk filters to the active anchor weapon', () => {
      // Globally filtering by Slideshot matches all 3 (Rose has it in 2, Matador has it in 1)
      expect(
        filterTelemetryMatchesByGear(perkMatches, perkSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          traitPerk: 'Slideshot',
        }).map((m) => m.activityId),
      ).toEqual(['m-rose-kc', 'm-rose-os-merged', 'm-ace-mat-slideshot']);

      // Scoped to Kinetic: Rose + Opening Shot matches ONLY the pre-merge originalSnapshotId match (even with Enhanced hash!)
      expect(
        filterTelemetryMatchesByGear(perkMatches, perkSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1006',
          traitPerk: 'Opening Shot',
        }).map((m) => m.activityId),
      ).toEqual(['m-rose-os-merged']);

      // Scoped to Kinetic: Rose + Kill Clip excludes the pre-merge Opening Shot match
      expect(
        filterTelemetryMatchesByGear(perkMatches, perkSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1006',
          traitPerk: 'Kill Clip',
        }).map((m) => m.activityId),
      ).toEqual(['m-rose-kc']);

      // Scoped to Kinetic Weapon Type (Hand Cannon) + Kill Clip matches only Rose KC
      expect(
        filterTelemetryMatchesByGear(perkMatches, perkSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kineticType: 'Hand Cannon',
          traitPerk: 'Kill Clip',
        }).map((m) => m.activityId),
      ).toEqual(['m-rose-kc']);
    });

    it('parses perk and roll URL parameters, enforces mutual exclusivity, and scopes trait perk options to selected weapons', () => {
      const allOptions = extractMetricsGearFilterOptions(
        perkMatches,
        perkSnapshots,
        WEAPONS_MAP,
      );

      // Base and Enhanced Opening Shot collapse into a single "Opening Shot" option
      expect(allOptions.traitPerks.map((p) => [p.name, p.matchCount])).toEqual([
        ['Opening Shot', 3],
        ['Slideshot', 3],
        ['Kill Clip', 1],
      ]);

      // Scoping to Kinetic: Rose narrows traitPerks to Rose's active traits (Opening Shot = 1, not 2 from Matador!)
      const roseScoped = getScopedMetricsGearFilterOptions(
        perkMatches,
        perkSnapshots,
        WEAPONS_MAP,
        { ...EMPTY_FILTER, kinetic: '1006' },
        allOptions,
        allOptions,
      );
      expect(roseScoped.traitPerks.map((p) => [p.name, p.matchCount])).toEqual([
        ['Slideshot', 2],
        ['Kill Clip', 1],
        ['Opening Shot', 1],
      ]);

      const roseKcRollKey = roseScoped.weaponRolls.find((r) =>
        r.traitPerks.some((p) => p.hash === String(KILL_CLIP.hash)),
      )?.rollKey;
      expect(roseKcRollKey).toBeDefined();

      // Valid perk param
      const parsedPerk = validateGearFilters(
        parseGearFilters(new URLSearchParams('kinetic=1006&perk=Kill+Clip')),
        allOptions,
      );
      expect(parsedPerk.traitPerk).toBe('Kill Clip');
      expect(parsedPerk.weaponRoll).toBe('');

      // Roll param takes precedence over perk param when both exist
      const parsedRoll = validateGearFilters(
        parseGearFilters(
          new URLSearchParams(
            `kinetic=1006&perk=Slideshot&roll=${encodeURIComponent(roseKcRollKey!)}`,
          ),
        ),
        allOptions,
      );
      expect(parsedRoll.weaponRoll).toBe(roseKcRollKey);
      expect(parsedRoll.traitPerk).toBe('');

      // Invalid perk / roll params are ignored
      const parsedInvalid = validateGearFilters(
        parseGearFilters(new URLSearchParams('perk=Not+A+Perk&roll=bogus')),
        allOptions,
      );
      expect(parsedInvalid.traitPerk).toBe('');
      expect(parsedInvalid.weaponRoll).toBe('');

      // Filtering by weaponRoll matches only that exact roll
      expect(
        filterTelemetryMatchesByGear(perkMatches, perkSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1006',
          weaponRoll: roseKcRollKey!,
        }).map((m) => m.activityId),
      ).toEqual(['m-rose-kc']);
    });

    it('prevents cross-weapon roll key collisions when instanceId is absent and both weapon slots are filtered', () => {
      const noInstanceSnapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-kinetic-has-perks': {
          id: 'snap-kinetic-has-perks',
          name: 'Rose Perks + Matador Other',
          isFocused: false,
          kinetic: {
            ...ROSE,
            instanceId: undefined,
            traitPerks: [SLIDESHOT, OPENING_SHOT],
          },
          energy: {
            ...MATADOR_64,
            instanceId: undefined,
            traitPerks: [KILL_CLIP],
          },
        },
        'snap-energy-has-perks': {
          id: 'snap-energy-has-perks',
          name: 'Rose Other + Matador Perks',
          isFocused: false,
          kinetic: {
            ...ROSE,
            instanceId: undefined,
            traitPerks: [KILL_CLIP],
          },
          energy: {
            ...MATADOR_64,
            instanceId: undefined,
            traitPerks: [SLIDESHOT, OPENING_SHOT],
          },
        },
      };

      const matches = [
        makeMatch({
          activityId: 'm-kinetic-match',
          snapshotId: 'snap-kinetic-has-perks',
        }),
        makeMatch({
          activityId: 'm-energy-only-same-perks',
          snapshotId: 'snap-energy-has-perks',
        }),
      ];

      const options = extractMetricsGearFilterOptions(
        matches,
        noInstanceSnapshots,
        WEAPONS_MAP,
      );
      const roseRollKey = options.weaponRolls.find(
        (roll) =>
          roll.weaponHash === '1006' &&
          roll.traitPerks.some((perk) => perk.name === 'Slideshot'),
      )?.rollKey;
      expect(roseRollKey).toBeDefined();

      // With both Kinetic (Rose) and Energy (Matador) selected, focusing Rose's roll must NOT match the Energy-only roll
      expect(
        filterTelemetryMatchesByGear(matches, noInstanceSnapshots, WEAPONS_MAP, {
          ...EMPTY_FILTER,
          kinetic: '1006',
          energy: '1003',
          weaponRoll: roseRollKey!,
        }).map((m) => m.activityId),
      ).toEqual(['m-kinetic-match']);
    });
  });
});
