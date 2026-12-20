import { describe, expect, it } from 'vitest';
import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import { EnergyBucket, KineticBucket } from '~/constants/hashes';
import type { GearFilterSelection } from '~/lib/gear-filters';
import {
  MAX_MAP_FIT_INSIGHTS,
  MIN_EXOTIC_PAIRING_GAMES,
  MIN_PAIRING_GAMES,
  deriveCompanionWeaponPairingInsight,
  deriveExoticArmorPairingInsight,
  deriveGearMapFitInsight,
  deriveMetricsAnchorGearInsights,
} from '~/lib/metrics-gear-insights';

const EMPTY_FILTERS: GearFilterSelection = {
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

const WEAPONS: Record<string, TelemetryWeaponSummary> = {
  '1001': {
    itemHash: 1001n,
    name: 'Ace of Spades',
    icon: '/icons/ace.png',
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 6,
    bucketHash: BigInt(KineticBucket),
  },
  '1002': {
    itemHash: 1002n,
    name: 'Multimach CCX',
    icon: '/icons/multimach.png',
    itemTypeDisplayName: 'Submachine Gun',
    tierType: 5,
    bucketHash: BigInt(KineticBucket),
  },
  '1003': {
    itemHash: 1003n,
    name: 'Rose',
    icon: '/icons/rose.png',
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 5,
    bucketHash: BigInt(KineticBucket),
  },
  '1004': {
    itemHash: 1004n,
    name: 'The Messenger',
    icon: '/icons/messenger.png',
    itemTypeDisplayName: 'Pulse Rifle',
    tierType: 5,
    bucketHash: BigInt(KineticBucket),
  },
  '2001': {
    itemHash: 2001n,
    name: 'Compact Defender',
    icon: '/icons/compact-defender.png',
    itemTypeDisplayName: 'Sidearm',
    tierType: 5,
    bucketHash: BigInt(EnergyBucket),
  },
  '2002': {
    itemHash: 2002n,
    name: 'Matador 64',
    icon: '/icons/matador.png',
    itemTypeDisplayName: 'Shotgun',
    tierType: 5,
    bucketHash: BigInt(EnergyBucket),
  },
  '2003': {
    itemHash: 2003n,
    name: 'Beloved',
    icon: '/icons/beloved.png',
    itemTypeDisplayName: 'Sniper Rifle',
    tierType: 5,
    bucketHash: BigInt(EnergyBucket),
  },
  '2004': {
    itemHash: 2004n,
    name: 'Igneous Hammer',
    icon: '/icons/igneous.png',
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 5,
    bucketHash: BigInt(EnergyBucket),
  },
};

const STOMPEES = {
  itemHash: 9001n,
  name: 'St0mp-EE5',
  icon: '/icons/stompees.png',
  itemTypeDisplayName: 'Leg Armor',
  tierType: 6,
  bucketHash: 20886954n,
};

const WORMHUSK = {
  itemHash: 9002n,
  name: 'Wormhusk Crown',
  icon: '/icons/wormhusk.png',
  itemTypeDisplayName: 'Helmet',
  tierType: 6,
  bucketHash: 3448274439n,
};

const KNUCKLEHEAD = {
  itemHash: 9003n,
  name: 'Knucklehead Radar',
  icon: '/icons/knucklehead.png',
  itemTypeDisplayName: 'Helmet',
  tierType: 6,
  bucketHash: 3448274439n,
};

const SNAPSHOTS: Record<string, TelemetrySnapshotSummary> = {
  'snap-ace-matador-stomp': {
    id: 'snap-ace-matador-stomp',
    name: 'Ace Matador Stompees',
    isFocused: false,
    kinetic: WEAPONS['1001'],
    energy: WEAPONS['2002'],
    exoticArmor: STOMPEES,
  },
  'snap-ace-beloved-stomp': {
    id: 'snap-ace-beloved-stomp',
    name: 'Ace Beloved Stompees',
    isFocused: false,
    kinetic: WEAPONS['1001'],
    energy: WEAPONS['2003'],
    exoticArmor: STOMPEES,
  },
  'snap-ace-sidearm-worm': {
    id: 'snap-ace-sidearm-worm',
    name: 'Ace Sidearm Wormhusk',
    isFocused: false,
    kinetic: WEAPONS['1001'],
    energy: WEAPONS['2001'],
    exoticArmor: WORMHUSK,
  },
  'snap-ace-matador-knuckle': {
    id: 'snap-ace-matador-knuckle',
    name: 'Ace Matador Knucklehead',
    isFocused: false,
    kinetic: WEAPONS['1001'],
    energy: WEAPONS['2002'],
    exoticArmor: KNUCKLEHEAD,
  },
  'snap-multimach-sidearm-stomp': {
    id: 'snap-multimach-sidearm-stomp',
    name: 'Multimach CQC',
    isFocused: false,
    kinetic: WEAPONS['1002'],
    energy: WEAPONS['2001'],
    exoticArmor: STOMPEES,
  },
  'snap-rose-sidearm-worm': {
    id: 'snap-rose-sidearm-worm',
    name: 'Rose Sidearm',
    isFocused: false,
    kinetic: WEAPONS['1003'],
    energy: WEAPONS['2001'],
    exoticArmor: WORMHUSK,
  },
  'snap-messenger-matador-stomp': {
    id: 'snap-messenger-matador-stomp',
    name: 'Messenger Lane Control',
    isFocused: false,
    kinetic: WEAPONS['1004'],
    energy: WEAPONS['2002'],
    exoticArmor: STOMPEES,
  },
};

let matchCounter = 0;

function makeMatch(overrides: Partial<TelemetryMatch> = {}): TelemetryMatch {
  matchCounter += 1;
  return {
    activityId: `act-${matchCounter}`,
    period: new Date(`2026-10-01T12:${String(matchCounter % 60).padStart(2, '0')}:00Z`),
    location: 'Javelin-4',
    activity: 'Trials of Osiris',
    estimatedGameMode: 'trials',
    kills: 15,
    deaths: 10,
    assists: 4,
    won: true,
    snapshotConfidence: 'high',
    ...overrides,
  };
}

function makeBatch(
  count: number,
  factory: (index: number) => Partial<TelemetryMatch>,
): TelemetryMatch[] {
  return Array.from({ length: count }, (_, idx) => makeMatch(factory(idx)));
}

describe('deriveCompanionWeaponPairingInsight', () => {
  it('ranks companion weapons by Win % then K/D, computes pooled deltas, and reports dual kill share %', () => {
    const matadorMatches = makeBatch(6, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 20,
      deaths: 10,
      won: idx < 5, // 5W-1L => 83%, 2.00 KD
      weaponKills: { '1001': 12, '2002': 6 }, // 60% anchor, 30% partner
    }));
    const belovedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 12,
      deaths: 10,
      won: idx < 2, // 2W-3L => 40%, 1.20 KD
      weaponKills: { '1001': 5, '2003': 5 },
    }));
    const sidearmMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-sidearm-worm',
      kills: 10,
      deaths: 10,
      won: idx < 2, // 2W-3L => 40%, 1.00 KD
      weaponKills: { '1001': 4, '2001': 4 },
    }));

    const insight = deriveCompanionWeaponPairingInsight(
      [...matadorMatches, ...belovedMatches, ...sidearmMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight).toBeDefined();
    expect(insight?.anchorLabel).toBe('Ace of Spades');
    expect(insight?.partnerSlot).toBe('energy');
    expect(insight?.qualifyingCount).toBe(3);
    expect(insight?.loadoutCount).toBe(3);
    expect(insight?.top.itemHash).toBe('2002');
    expect(insight?.top.name).toBe('Matador 64');
    expect(insight?.top.winPct).toBe(83);
    expect(insight?.top.kd).toBe(2);
    expect(insight?.top.anchorKillSharePct).toBe(60);
    expect(insight?.top.partnerKillSharePct).toBe(30);

    // Pooled alternatives: 4W / 10G = 40% W, 110K / 100D = 1.10 KD
    expect(insight?.winPctDelta).toBe(43);
    expect(insight?.kdDelta).toBe(0.9);
    expect(insight?.alternatives.map((item) => item.itemHash)).toEqual([
      '2003',
      '2001',
    ]);
  });

  it('supports Energy anchor weapon and Energy weapon type grouping by Kinetic partners', () => {
    const multimachMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 16,
      deaths: 10,
      won: idx < 4, // 80%, 1.60 KD
      weaponKills: { '1002': 8, '2001': 6 },
    }));
    const roseMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-rose-sidearm-worm',
      kills: 10,
      deaths: 10,
      won: idx < 2, // 40%, 1.00 KD
      weaponKills: { '1003': 6, '2001': 2 },
    }));

    const byEnergyWeapon = deriveCompanionWeaponPairingInsight(
      [...multimachMatches, ...roseMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, energy: '2001' },
    );
    expect(byEnergyWeapon?.anchorLabel).toBe('Compact Defender');
    expect(byEnergyWeapon?.partnerSlot).toBe('kinetic');
    expect(byEnergyWeapon?.top.name).toBe('Multimach CCX');
    expect(byEnergyWeapon?.top.anchorKillSharePct).toBe(38);
    expect(byEnergyWeapon?.top.partnerKillSharePct).toBe(50);

    const byEnergyType = deriveCompanionWeaponPairingInsight(
      [...multimachMatches, ...roseMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, energyType: 'Sidearm' },
    );
    expect(byEnergyType?.anchorLabel).toBe('Sidearm');
    expect(byEnergyType?.top.itemHash).toBe('1002');
    expect(byEnergyType?.top.anchorKillSharePct).toBe(38);
  });

  it('hides pairing insight when below minimum games or minimum distinct pairings', () => {
    const belowMinGames = [
      ...makeBatch(MIN_PAIRING_GAMES, () => ({
        snapshotId: 'snap-ace-matador-stomp',
      })),
      ...makeBatch(MIN_PAIRING_GAMES - 1, () => ({
        snapshotId: 'snap-ace-beloved-stomp',
      })),
    ];

    expect(
      deriveCompanionWeaponPairingInsight(
        belowMinGames,
        SNAPSHOTS,
        WEAPONS,
        { ...EMPTY_FILTERS, kinetic: '1001' },
      ),
    ).toBeUndefined();

    const singlePartner = makeBatch(10, () => ({
      snapshotId: 'snap-ace-matador-stomp',
    }));
    expect(
      deriveCompanionWeaponPairingInsight(
        singlePartner,
        SNAPSHOTS,
        WEAPONS,
        { ...EMPTY_FILTERS, kinetic: '1001' },
      ),
    ).toBeUndefined();
  });

  it('returns undefined when both weapon slots are locked or only Exotic Armor is filtered', () => {
    const matches = [
      ...makeBatch(5, () => ({ snapshotId: 'snap-ace-matador-stomp' })),
      ...makeBatch(5, () => ({ snapshotId: 'snap-ace-beloved-stomp' })),
    ];

    expect(
      deriveCompanionWeaponPairingInsight(matches, SNAPSHOTS, WEAPONS, {
        ...EMPTY_FILTERS,
        kinetic: '1001',
        energy: '2002',
      }),
    ).toBeUndefined();

    expect(
      deriveCompanionWeaponPairingInsight(matches, SNAPSHOTS, WEAPONS, {
        ...EMPTY_FILTERS,
        exoticArmor: '9001',
      }),
    ).toBeUndefined();
  });

  it('breaks ties deterministically by K/D, then games, then alphabetical name, and handles missing weaponKills telemetry', () => {
    const belovedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 15,
      deaths: 10, // 1.50 KD
      won: idx < 3, // 60%
      weaponKills: undefined,
    }));
    const matadorMatches = makeBatch(6, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 15,
      deaths: 10, // 1.50 KD
      won: idx < 4, // 67% -> Wait: make both 60% by using 5 games each
      weaponKills: undefined,
    })).slice(0, 5);
    // Ensure both are 3W-2L (60%) and 1.50 KD, 5 games -> alphabetical: Beloved beats Matador 64
    matadorMatches[3] = makeMatch({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 15,
      deaths: 10,
      won: false,
      weaponKills: undefined,
    });
    matadorMatches[4] = makeMatch({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 15,
      deaths: 10,
      won: false,
      weaponKills: undefined,
    });

    const insight = deriveCompanionWeaponPairingInsight(
      [...matadorMatches, ...belovedMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight?.top.name).toBe('Beloved');
    expect(insight?.top.anchorKillSharePct).toBeNull();
    expect(insight?.top.partnerKillSharePct).toBeNull();
    expect(insight?.winPctDelta).toBe(0);
    expect(insight?.kdDelta).toBe(0);
  });

  it('reports 0% anchor kill share when weaponKills telemetry exists and anchor had zero final blows', () => {
    const matadorMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 10,
      deaths: 5,
      won: idx < 4, // 80%
      weaponKills: { '2002': 6 }, // 60% partner, 0% anchor
    }));
    const belovedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 10,
      deaths: 10,
      won: idx < 2, // 40%
      weaponKills: { '1001': 5, '2003': 3 },
    }));

    const insight = deriveCompanionWeaponPairingInsight(
      [...matadorMatches, ...belovedMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight?.top.itemHash).toBe('2002');
    expect(insight?.top.anchorKillSharePct).toBe(0);
    expect(insight?.top.partnerKillSharePct).toBe(60);
  });

  it('includes ability-only matches (weaponKills omitted) in the Kill Share % denominator when weapon telemetry is available', () => {
    const matadorWeaponMatches = makeBatch(3, () => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 20,
      deaths: 10,
      won: true,
      weaponKills: { '1001': 12, '2002': 6 }, // 36 anchor, 18 partner across 60 kills
    }));
    const matadorAbilityOnlyMatches = makeBatch(3, () => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 20,
      deaths: 10,
      won: true,
      weaponKills: undefined, // 60 ability kills => 120 total kills
    }));
    const belovedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 10,
      deaths: 10,
      won: idx < 2,
      weaponKills: { '1001': 5, '2003': 3 },
    }));

    const insight = deriveCompanionWeaponPairingInsight(
      [...matadorWeaponMatches, ...matadorAbilityOnlyMatches, ...belovedMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
      true,
    );

    expect(insight?.top.itemHash).toBe('2002');
    expect(insight?.top.games).toBe(6);
    // 36 / 120 = 30% anchor, 18 / 120 = 15% partner (not overstated to 60% / 30%)
    expect(insight?.top.anchorKillSharePct).toBe(30);
    expect(insight?.top.partnerKillSharePct).toBe(15);
  });

  it('skips un-snapshotted matches with ambiguous mid-match partner swaps', () => {
    const unambiguousMatador = makeBatch(5, () => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 16,
      deaths: 10,
      won: true,
    }));
    const unambiguousBeloved = makeBatch(4, () => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 12,
      deaths: 10,
      won: false,
    }));
    // No snapshot and kills with BOTH Beloved (2003) and Compact Defender (2001) in energy slot
    const ambiguousSwapMatch = makeMatch({
      snapshotId: undefined,
      snapshotConfidence: undefined,
      kills: 15,
      deaths: 10,
      won: true,
      weaponKills: { '1001': 5, '2003': 5, '2001': 5 },
    });

    const insight = deriveCompanionWeaponPairingInsight(
      [...unambiguousMatador, ...unambiguousBeloved, ambiguousSwapMatch],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    // Beloved stays at 4 games (< 5) because the ambiguous swap match is not misattributed
    expect(insight).toBeUndefined();
  });

  it('breaks Win % ties by K/D and then by higher game count', () => {
    const belovedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-beloved-stomp',
      kills: 16,
      deaths: 10, // 1.60 KD
      won: idx < 3, // 60%
    }));
    const matadorMatches = makeBatch(10, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 16,
      deaths: 10, // 1.60 KD
      won: idx < 6, // 60%
    }));

    const insight = deriveCompanionWeaponPairingInsight(
      [...belovedMatches, ...matadorMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight?.top.name).toBe('Matador 64');
    expect(insight?.top.games).toBe(10);
  });
});

describe('deriveExoticArmorPairingInsight', () => {
  it('uses pre-merge originalSnapshotId attribution and computes Win % and K/D deltas', () => {
    // 5 matches merged into snap-ace-matador-stomp (St0mp-EE5), but originally played on Wormhusk
    const wormhuskMergedMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      originalSnapshotId: 'snap-ace-sidearm-worm',
      kills: 18,
      deaths: 10, // 1.80 KD
      won: idx < 4, // 80% W
    }));

    const stompeesMatches = makeBatch(5, (idx) => ({
      snapshotId: 'snap-ace-matador-stomp',
      kills: 12,
      deaths: 10, // 1.20 KD
      won: idx < 2, // 40% W
    }));

    const insight = deriveExoticArmorPairingInsight(
      [...stompeesMatches, ...wormhuskMergedMatches],
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight).toBeDefined();
    expect(insight?.anchorLabel).toBe('Ace of Spades');
    expect(insight?.qualifyingCount).toBe(2);
    expect(insight?.top.itemHash).toBe('9002');
    expect(insight?.top.name).toBe('Wormhusk Crown');
    expect(insight?.top.winPct).toBe(80);
    expect(insight?.top.kd).toBe(1.8);
    expect(insight?.winPctDelta).toBe(40);
    expect(insight?.kdDelta).toBe(0.6);
    expect(insight?.alternatives[0]?.name).toBe('St0mp-EE5');
  });

  it('hides when sample threshold is unmet, exotic armor filter is already active, or no weapon filter is active', () => {
    const underThreshold = [
      ...makeBatch(MIN_EXOTIC_PAIRING_GAMES, () => ({
        snapshotId: 'snap-ace-matador-stomp',
      })),
      ...makeBatch(MIN_EXOTIC_PAIRING_GAMES - 1, () => ({
        snapshotId: 'snap-ace-sidearm-worm',
      })),
    ];

    expect(
      deriveExoticArmorPairingInsight(underThreshold, SNAPSHOTS, WEAPONS, {
        ...EMPTY_FILTERS,
        kinetic: '1001',
      }),
    ).toBeUndefined();

    const enoughMatches = [
      ...makeBatch(5, () => ({ snapshotId: 'snap-ace-matador-stomp' })),
      ...makeBatch(5, () => ({ snapshotId: 'snap-ace-sidearm-worm' })),
    ];

    expect(
      deriveExoticArmorPairingInsight(enoughMatches, SNAPSHOTS, WEAPONS, {
        ...EMPTY_FILTERS,
        kinetic: '1001',
        exoticArmor: '9001',
      }),
    ).toBeUndefined();

    expect(
      deriveExoticArmorPairingInsight(enoughMatches, SNAPSHOTS, WEAPONS, {
        ...EMPTY_FILTERS,
        exoticArmor: '9001',
      }),
    ).toBeUndefined();
  });
});

describe('deriveGearMapFitInsight', () => {
  it('flags maps where active gear significantly underperforms character baseline and suggests highest-performing alternative weapon', () => {
    // Anomaly: Ace struggles (3 games, 0.70 KD, 0% W) while Multimach shines (3 games, 1.80 KD, 100% W)
    const anomalyAce = makeBatch(3, () => ({
      location: 'The Anomaly',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 7,
      deaths: 10,
      won: false,
    }));
    const anomalyMultimach = makeBatch(3, () => ({
      location: 'The Anomaly',
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 18,
      deaths: 10,
      won: true,
    }));
    const anomalyRose = makeBatch(2, () => ({
      location: 'The Anomaly',
      snapshotId: 'snap-rose-sidearm-worm',
      kills: 13,
      deaths: 10,
      won: true,
    }));

    // Javelin-4: Ace outperforms baseline -> should NOT be flagged
    const javelinAce = makeBatch(4, () => ({
      location: 'Javelin-4',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 20,
      deaths: 10,
      won: true,
    }));
    const javelinOther = makeBatch(3, () => ({
      location: 'Javelin-4',
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 10,
      deaths: 10,
      won: false,
    }));

    const baseline = [
      ...anomalyAce,
      ...anomalyMultimach,
      ...anomalyRose,
      ...javelinAce,
      ...javelinOther,
    ];
    const gearMatches = [...anomalyAce, ...javelinAce];

    const insight = deriveGearMapFitInsight(
      baseline,
      gearMatches,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight).toBeDefined();
    expect(insight?.maps).toHaveLength(1);
    expect(insight?.maps[0]?.location).toBe('The Anomaly');
    expect(insight?.maps[0]?.gearKd).toBe(0.7);
    expect(insight?.maps[0]?.kdDelta).toBeLessThanOrEqual(-0.2);
    expect(insight?.maps[0]?.winPctDelta).toBeLessThanOrEqual(-15);
    expect(insight?.maps[0]?.pivot).toMatchObject({
      kind: 'weapon',
      id: '1002',
      name: 'Multimach CCX',
      slot: 'kinetic',
      games: 3,
      kd: 1.8,
      winPct: 100,
    });
  });

  it('falls back to alternative Weapon Type when no single alternative weapon has enough games on that map', () => {
    const burnoutPulse = makeBatch(3, () => ({
      location: 'Burnout',
      snapshotId: 'snap-messenger-matador-stomp',
      kills: 8,
      deaths: 10,
      won: false,
    }));
    // 1 game on Ace (Hand Cannon) + 1 game on Rose (Hand Cannon) => 2 Hand Cannon games!
    const burnoutAlt1 = makeMatch({
      location: 'Burnout',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 16,
      deaths: 10,
      won: true,
    });
    const burnoutAlt2 = makeMatch({
      location: 'Burnout',
      snapshotId: 'snap-rose-sidearm-worm',
      kills: 18,
      deaths: 10,
      won: true,
    });

    const insight = deriveGearMapFitInsight(
      [...burnoutPulse, burnoutAlt1, burnoutAlt2],
      burnoutPulse,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kineticType: 'Pulse Rifle' },
    );

    expect(insight?.maps[0]?.pivot).toMatchObject({
      kind: 'weaponType',
      id: 'Hand Cannon',
      name: 'Hand Cannon',
      slot: 'kinetic',
      games: 2,
      kd: 1.7,
      winPct: 100,
    });
  });

  it('suggests alternative Exotic Armor when filtering by Exotic Armor, and Loadout when filtering a weapon combo', () => {
    const mapStompees = makeBatch(3, () => ({
      location: 'Cauldron',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 8,
      deaths: 10,
      won: false,
    }));
    const mapWormhusk = makeBatch(3, () => ({
      location: 'Cauldron',
      snapshotId: 'snap-ace-sidearm-worm',
      kills: 17,
      deaths: 10,
      won: true,
    }));

    const exoticOnlyInsight = deriveGearMapFitInsight(
      [...mapStompees, ...mapWormhusk],
      mapStompees,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, exoticArmor: '9001' },
    );

    expect(exoticOnlyInsight?.maps[0]?.pivot).toMatchObject({
      kind: 'exoticArmor',
      id: '9002',
      name: 'Wormhusk Crown',
    });

    const comboInsight = deriveGearMapFitInsight(
      [...mapStompees, ...mapWormhusk],
      mapStompees,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001', energy: '2002' },
    );

    expect(comboInsight?.maps[0]?.pivot).toMatchObject({
      kind: 'loadout',
      id: 'snap-ace-sidearm-worm',
      name: 'Ace Sidearm Wormhusk',
    });
  });

  it('respects minimum gear-game and alternative-game guards, sorts by worst K/D delta, and caps at MAX_MAP_FIT_INSIGHTS', () => {
    const maps = ['Dead Cliffs', 'Wormhaven', 'Endless Vale', 'Distant Shore'];
    const baseline: TelemetryMatch[] = [];
    const gear: TelemetryMatch[] = [];

    maps.forEach((location, idx) => {
      const gearBatch = makeBatch(3, () => ({
        location,
        snapshotId: 'snap-ace-matador-stomp',
        kills: 5 + idx, // 0.5, 0.6, 0.7, 0.8 KD
        deaths: 10,
        won: false,
      }));
      const altBatch = makeBatch(3, () => ({
        location,
        snapshotId: 'snap-multimach-sidearm-stomp',
        kills: 18,
        deaths: 10,
        won: true,
      }));
      baseline.push(...gearBatch, ...altBatch);
      gear.push(...gearBatch);
    });

    // Under-sample map (only 2 gear games) should be ignored
    const lowSampleGear = makeBatch(2, () => ({
      location: 'Altar of Flame',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 2,
      deaths: 10,
      won: false,
    }));
    const lowSampleAlt = makeBatch(3, () => ({
      location: 'Altar of Flame',
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 20,
      deaths: 10,
      won: true,
    }));
    baseline.push(...lowSampleGear, ...lowSampleAlt);
    gear.push(...lowSampleGear);

    const insight = deriveGearMapFitInsight(
      baseline,
      gear,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight?.maps).toHaveLength(MAX_MAP_FIT_INSIGHTS);
    expect(insight?.maps.map((item) => item.location)).toEqual([
      'Dead Cliffs',
      'Wormhaven',
      'Endless Vale',
    ]);
  });

  it('still flags an underperforming map with no pivot when no single alternative meets the pivot sample threshold', () => {
    const gearBatch = makeBatch(3, () => ({
      location: 'Midtown',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 6,
      deaths: 10,
      won: false,
    }));
    // Two different alternatives with 1 game each (different weapon types & snapshots)
    const alt1 = makeMatch({
      location: 'Midtown',
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 20,
      deaths: 10,
      won: true,
    });
    const alt2 = makeMatch({
      location: 'Midtown',
      snapshotId: 'snap-messenger-matador-stomp',
      kills: 20,
      deaths: 10,
      won: true,
    });

    const insight = deriveGearMapFitInsight(
      [...gearBatch, alt1, alt2],
      gearBatch,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight?.maps).toHaveLength(1);
    expect(insight?.maps[0]?.location).toBe('Midtown');
    expect(insight?.maps[0]?.pivot).toBeUndefined();
  });

  it('does not count unattributed matches without known different gear toward the alternative-gear minimum', () => {
    const weakAceMatches = makeBatch(3, () => ({
      location: 'Exodus Blue',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 6,
      deaths: 10,
      won: false,
    }));
    const unattributedMatches = makeBatch(3, () => ({
      location: 'Exodus Blue',
      snapshotId: undefined,
      snapshotConfidence: undefined,
      kills: 20,
      deaths: 10,
      won: true,
      weaponKills: undefined,
    }));

    const insight = deriveGearMapFitInsight(
      [...weakAceMatches, ...unattributedMatches],
      weakAceMatches,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001' },
    );

    expect(insight).toBeUndefined();
  });

  it('prefers observed loadouts and never recommends the already-selected weapon under weapon + exoticArmor filters', () => {
    // Filtering Ace + St0mp-EE5 (weak on Cauldron), while Ace + Wormhusk is strong on Cauldron
    const aceStompWeak = makeBatch(3, () => ({
      location: 'Cauldron',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 7,
      deaths: 10,
      won: false,
    }));
    const aceWormStrong = makeBatch(3, () => ({
      location: 'Cauldron',
      snapshotId: 'snap-ace-sidearm-worm',
      kills: 19,
      deaths: 10,
      won: true,
    }));

    const withLoadoutPivot = deriveGearMapFitInsight(
      [...aceStompWeak, ...aceWormStrong],
      aceStompWeak,
      SNAPSHOTS,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001', exoticArmor: '9001' },
    );

    expect(withLoadoutPivot?.maps[0]?.pivot).toMatchObject({
      kind: 'loadout',
      id: 'snap-ace-sidearm-worm',
      name: 'Ace Sidearm Wormhusk',
    });

    // When no single loadout reaches 2 games, fallback must still exclude Ace (1001) and suggest Wormhusk instead
    const altSnapA = {
      ...SNAPSHOTS['snap-ace-sidearm-worm'],
      id: 'snap-alt-a',
      name: 'Ace Wormhusk A',
    };
    const altSnapB = {
      ...SNAPSHOTS['snap-ace-sidearm-worm'],
      id: 'snap-alt-b',
      name: 'Ace Wormhusk B',
    };
    const customSnapshots = {
      ...SNAPSHOTS,
      'snap-alt-a': altSnapA,
      'snap-alt-b': altSnapB,
    };
    const aceWormSplit = [
      makeMatch({
        location: 'Cauldron',
        snapshotId: 'snap-alt-a',
        kills: 19,
        deaths: 10,
        won: true,
      }),
      makeMatch({
        location: 'Cauldron',
        snapshotId: 'snap-alt-b',
        kills: 18,
        deaths: 10,
        won: true,
      }),
    ];

    const fallbackPivot = deriveGearMapFitInsight(
      [...aceStompWeak, ...aceWormSplit],
      aceStompWeak,
      customSnapshots,
      WEAPONS,
      { ...EMPTY_FILTERS, kinetic: '1001', exoticArmor: '9001' },
    );

    expect(fallbackPivot?.maps[0]?.pivot).toMatchObject({
      kind: 'exoticArmor',
      id: '9002',
      name: 'Wormhusk Crown',
    });
  });
});

describe('deriveMetricsAnchorGearInsights', () => {
  it('returns undefined when no gear filter is active or scoped gear matches are empty', () => {
    const matches = makeBatch(4, () => ({
      snapshotId: 'snap-ace-matador-stomp',
    }));

    expect(
      deriveMetricsAnchorGearInsights({
        scopedBaselineMatches: matches,
        scopedGearMatches: matches,
        snapshots: SNAPSHOTS,
        weapons: WEAPONS,
        filters: EMPTY_FILTERS,
      }),
    ).toBeUndefined();

    expect(
      deriveMetricsAnchorGearInsights({
        scopedBaselineMatches: matches,
        scopedGearMatches: [],
        snapshots: SNAPSHOTS,
        weapons: WEAPONS,
        filters: { ...EMPTY_FILTERS, kinetic: '1001' },
      }),
    ).toBeUndefined();
  });

  it('labels a frame-only filter when the caller does not supply a frame name', () => {
    const snapshotId = 'snap-rose-frame';
    const matches = makeBatch(3, () => ({ snapshotId }));
    const snapshots = {
      [snapshotId]: {
        id: snapshotId,
        name: 'Rose',
        isFocused: false,
        kinetic: {
          ...WEAPONS['1003'],
          intrinsicFrame: { hash: 601n, name: 'Lightweight Frame' },
        },
      },
    };

    expect(
      deriveMetricsAnchorGearInsights({
        scopedBaselineMatches: matches,
        scopedGearMatches: matches,
        snapshots,
        weapons: WEAPONS,
        filters: { ...EMPTY_FILTERS, intrinsicFrame: '601' },
      }),
    ).toMatchObject({ anchorLabel: 'Selected Frame' });
  });

  it('returns unmet threshold reasons when a gear filter is active but sample sizes fall short', () => {
    const matches = [
      ...makeBatch(5, () => ({
        location: 'Javelin-4',
        snapshotId: 'snap-ace-matador-stomp',
      })),
      ...makeBatch(2, () => ({
        location: 'Burnout',
        snapshotId: 'snap-ace-sidearm-worm',
      })),
    ];

    const insights = deriveMetricsAnchorGearInsights({
      scopedBaselineMatches: matches,
      scopedGearMatches: matches,
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
      filters: { ...EMPTY_FILTERS, kinetic: '1001' },
    });

    expect(insights).toBeDefined();
    expect(insights?.companionPairing).toBeUndefined();
    expect(insights?.exoticPairing).toBeUndefined();
    expect(insights?.mapFit).toBeUndefined();
    expect(insights?.matchCount).toBe(7);
    expect(insights?.unmetReasons).toEqual([
      {
        kind: 'pairing',
        label: 'Best Pairing',
        detail:
          'Only 1 Energy partner has 5+ matches (next closest has 2/5).',
      },
      {
        kind: 'exotic',
        label: 'Best Exotic Pairing',
        detail: 'Only 1 Exotic armor has 5+ matches (next closest has 2/5).',
      },
      {
        kind: 'mapFit',
        label: 'Map Fit & Pivots',
        detail:
          'Needs 3+ matches with Ace of Spades and 2+ matches on other gear on the same map.',
      },
    ]);
  });

  it('returns all three insight sections together when sample thresholds are met', () => {
    const matadorStomp = makeBatch(5, (idx) => ({
      location: 'Javelin-4',
      snapshotId: 'snap-ace-matador-stomp',
      kills: 18,
      deaths: 10,
      won: idx < 4,
      weaponKills: { '1001': 10, '2002': 6 },
    }));
    const sidearmWorm = makeBatch(5, (idx) => ({
      location: 'The Anomaly',
      snapshotId: 'snap-ace-sidearm-worm',
      kills: 8,
      deaths: 10,
      won: idx < 1,
      weaponKills: { '1001': 3, '2001': 4 },
    }));
    const anomalyAlt = makeBatch(4, () => ({
      location: 'The Anomaly',
      snapshotId: 'snap-multimach-sidearm-stomp',
      kills: 19,
      deaths: 10,
      won: true,
      weaponKills: { '1002': 12, '2001': 5 },
    }));

    const scopedGear = [...matadorStomp, ...sidearmWorm];
    const scopedBaseline = [...scopedGear, ...anomalyAlt];

    const insights = deriveMetricsAnchorGearInsights({
      scopedBaselineMatches: scopedBaseline,
      scopedGearMatches: scopedGear,
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
      filters: { ...EMPTY_FILTERS, kinetic: '1001' },
    });

    expect(insights).toBeDefined();
    expect(insights?.companionPairing?.top.name).toBe('Matador 64');
    expect(insights?.exoticPairing?.top.name).toBe('St0mp-EE5');
    expect(insights?.mapFit?.maps[0]?.location).toBe('The Anomaly');
    expect(insights?.mapFit?.maps[0]?.pivot?.name).toBe('Multimach CCX');
  });
});
