import { describe, expect, it } from 'vitest';
import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import {
  formatCompanionPairingGap,
  formatExoticPairingGap,
  formatMapFitGap,
  resolveAnchorDisplayLabel,
  resolveCompanionAnchorLabel,
} from '~/components/metrics-anchor-insights/insight-formatters';
import { EnergyBucket, KineticBucket } from '~/constants/hashes';

import { UNNAMED_TRAIT_PERK_KEY, getTraitPerkFilterKey } from './attribution';
import { evaluateCompanionPairing } from './companion-pairing';
import { createEvaluationContext, selectScopedMatches } from './context';
import { evaluateAnchorGear } from './engine';
import { evaluateExoticPairing } from './exotic-pairing';
import { evaluateMapFit } from './map-fit';
import { DEFAULT_THRESHOLDS } from './types';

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

let seq = 0;

function makeMatch(overrides: Partial<TelemetryMatch> = {}): TelemetryMatch {
  seq += 1;
  return {
    activityId: `eval-act-${seq}`,
    period: new Date(`2026-10-01T12:${String(seq % 60).padStart(2, '0')}:00Z`),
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

describe('evaluateCompanionPairing', () => {
  it('ranks companion weapons by Win % then K/D, computes pooled deltas, and reports dual kill share %', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(6, (idx) => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 20,
          deaths: 10,
          won: idx < 5,
          weaponKills: { '1001': 12, '2002': 6 },
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-beloved-stomp',
          kills: 12,
          deaths: 10,
          won: idx < 2,
          weaponKills: { '1001': 5, '2003': 5 },
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-sidearm-worm',
          kills: 10,
          deaths: 10,
          won: idx < 2,
          weaponKills: { '1001': 4, '2001': 4 },
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateCompanionPairing(ctx, { kinetic: '1001' });
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    expect(outcome.insight.partnerSlot).toBe('energy');
    expect(outcome.insight.qualifyingCount).toBe(3);
    expect(outcome.insight.loadoutCount).toBe(3);
    expect(outcome.insight.top).toMatchObject({
      itemHash: '2002',
      name: 'Matador 64',
      winPct: 83,
      kd: 2,
      anchorKillSharePct: 60,
      partnerKillSharePct: 30,
    });
    expect(outcome.insight.winPctDelta).toBe(43);
    expect(outcome.insight.kdDelta).toBe(0.9);
    expect(outcome.insight.alternatives.map((item) => item.itemHash)).toEqual([
      '2003',
      '2001',
    ]);
  });

  it('supports Energy anchor weapon and Energy weapon type grouping by Kinetic partners', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-multimach-sidearm-stomp',
          kills: 16,
          deaths: 10,
          won: idx < 4,
          weaponKills: { '1002': 8, '2001': 6 },
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-rose-sidearm-worm',
          kills: 10,
          deaths: 10,
          won: idx < 2,
          weaponKills: { '1003': 6, '2001': 2 },
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const byWeapon = evaluateCompanionPairing(ctx, { energy: '2001' });
    expect(byWeapon.status).toBe('ready');
    if (byWeapon.status === 'ready') {
      expect(byWeapon.insight.partnerSlot).toBe('kinetic');
      expect(byWeapon.insight.top).toMatchObject({
        name: 'Multimach CCX',
        anchorKillSharePct: 38,
        partnerKillSharePct: 50,
      });
    }

    const byType = evaluateCompanionPairing(ctx, { energyType: 'Sidearm' });
    expect(byType.status).toBe('ready');
    if (byType.status === 'ready') {
      expect(byType.insight.top.itemHash).toBe('1002');
      expect(byType.insight.top.anchorKillSharePct).toBe(38);
    }
  });

  it('returns structured insufficient_sample gaps and respects ability-only denominators', () => {
    const lowCtx = createEvaluationContext({
      matches: [
        ...makeBatch(DEFAULT_THRESHOLDS.minPairingGames, () => ({
          snapshotId: 'snap-ace-matador-stomp',
        })),
        ...makeBatch(DEFAULT_THRESHOLDS.minPairingGames - 1, () => ({
          snapshotId: 'snap-ace-beloved-stomp',
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const gapOutcome = evaluateCompanionPairing(lowCtx, { kinetic: '1001' });
    expect(gapOutcome).toEqual({
      status: 'insufficient_sample',
      gap: {
        code: 'single_qualifying_candidate',
        partnerSlot: 'energy',
        totalMatches: 9,
        candidateCount: 2,
        qualifyingCount: 1,
        topGames: 5,
        secondGames: 4,
        minGamesRequired: 5,
        minCandidatesRequired: 2,
      },
    });

    const abilityCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 20,
          deaths: 10,
          won: true,
          weaponKills: { '1001': 12, '2002': 6 },
        })),
        ...makeBatch(3, () => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 20,
          deaths: 10,
          won: true,
          weaponKills: undefined,
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-beloved-stomp',
          kills: 10,
          deaths: 10,
          won: idx < 2,
          weaponKills: { '1001': 5, '2003': 3 },
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
      hasWeaponTelemetry: true,
    });

    const abilityOutcome = evaluateCompanionPairing(abilityCtx, {
      kinetic: '1001',
    });
    expect(abilityOutcome.status).toBe('ready');
    if (abilityOutcome.status === 'ready') {
      expect(abilityOutcome.insight.top.anchorKillSharePct).toBe(30);
      expect(abilityOutcome.insight.top.partnerKillSharePct).toBe(15);
    }
  });

  it('skips ambiguous un-snapshotted swaps, breaks ties deterministically, and returns not_applicable for locked slots', () => {
    const swapCtx = createEvaluationContext({
      matches: [
        ...makeBatch(5, () => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 16,
          deaths: 10,
          won: true,
        })),
        ...makeBatch(4, () => ({
          snapshotId: 'snap-ace-beloved-stomp',
          kills: 12,
          deaths: 10,
          won: false,
        })),
        makeMatch({
          snapshotId: undefined,
          snapshotConfidence: undefined,
          kills: 15,
          deaths: 10,
          won: true,
          weaponKills: { '1001': 5, '2003': 5, '2001': 5 },
        }),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    expect(evaluateCompanionPairing(swapCtx, { kinetic: '1001' }).status).toBe(
      'insufficient_sample',
    );
    expect(
      evaluateCompanionPairing(swapCtx, { kinetic: '1001', energy: '2002' }),
    ).toEqual({ status: 'not_applicable' });
    expect(evaluateCompanionPairing(swapCtx, { exoticArmor: '9001' })).toEqual({
      status: 'not_applicable',
    });

    const tieCtx = createEvaluationContext({
      matches: [
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-beloved-stomp',
          kills: 15,
          deaths: 10,
          won: idx < 3,
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 15,
          deaths: 10,
          won: idx < 3,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    const tieOutcome = evaluateCompanionPairing(tieCtx, { kinetic: '1001' });
    expect(tieOutcome.status).toBe('ready');
    if (tieOutcome.status === 'ready') {
      expect(tieOutcome.insight.top.name).toBe('Beloved');
      expect(tieOutcome.insight.top.anchorKillSharePct).toBeNull();
      expect(tieOutcome.insight.top.partnerKillSharePct).toBeNull();
    }
  });
});

describe('evaluateExoticPairing', () => {
  it('uses pre-merge originalSnapshotId attribution and computes Win % and K/D deltas', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-matador-stomp',
          kills: 12,
          deaths: 10,
          won: idx < 2,
        })),
        ...makeBatch(5, (idx) => ({
          snapshotId: 'snap-ace-matador-stomp',
          originalSnapshotId: 'snap-ace-sidearm-worm',
          kills: 18,
          deaths: 10,
          won: idx < 4,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateExoticPairing(ctx, { kinetic: '1001' });
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    expect(outcome.insight.qualifyingCount).toBe(2);
    expect(outcome.insight.top).toMatchObject({
      itemHash: '9002',
      name: 'Wormhusk Crown',
      winPct: 80,
      kd: 1.8,
    });
    expect(outcome.insight.winPctDelta).toBe(40);
    expect(outcome.insight.kdDelta).toBe(0.6);
    expect(outcome.insight.alternatives[0]?.name).toBe('St0mp-EE5');

    expect(
      evaluateExoticPairing(ctx, { kinetic: '1001', exoticArmor: '9001' }),
    ).toEqual({ status: 'not_applicable' });
    expect(evaluateExoticPairing(ctx, { exoticArmor: '9001' })).toEqual({
      status: 'not_applicable',
    });
  });
});

describe('evaluateMapFit', () => {
  it('flags underperforming maps, prefers weapon/type/exotic/loadout pivots, and caps at maxMapFitInsights', () => {
    const maps = ['Dead Cliffs', 'Wormhaven', 'Endless Vale', 'Distant Shore'];
    const matches: TelemetryMatch[] = [];
    maps.forEach((location, idx) => {
      matches.push(
        ...makeBatch(3, () => ({
          location,
          snapshotId: 'snap-ace-matador-stomp',
          kills: 5 + idx,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location,
          snapshotId: 'snap-multimach-sidearm-stomp',
          kills: 18,
          deaths: 10,
          won: true,
        })),
      );
    });
    matches.push(
      ...makeBatch(4, () => ({
        location: 'Javelin-4',
        snapshotId: 'snap-ace-matador-stomp',
        kills: 20,
        deaths: 10,
        won: true,
      })),
      ...makeBatch(3, () => ({
        location: 'Javelin-4',
        snapshotId: 'snap-multimach-sidearm-stomp',
        kills: 10,
        deaths: 10,
        won: false,
      })),
    );

    const ctx = createEvaluationContext({
      matches,
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    const outcome = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    expect(outcome.insight.maps).toHaveLength(
      DEFAULT_THRESHOLDS.maxMapFitInsights,
    );
    expect(outcome.insight.maps.map((m) => m.location)).toEqual([
      'Dead Cliffs',
      'Wormhaven',
      'Endless Vale',
    ]);
    expect(outcome.insight.maps[0]?.pivot).toMatchObject({
      kind: 'weapon',
      id: '1002',
      name: 'Multimach CCX',
      slot: 'kinetic',
    });
  });

  it('falls back to weaponType, exoticArmor, and loadout pivots and ignores unattributed alternatives', () => {
    const typeCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Burnout',
          snapshotId: 'snap-messenger-matador-stomp',
          kills: 8,
          deaths: 10,
          won: false,
        })),
        makeMatch({
          location: 'Burnout',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 16,
          deaths: 10,
          won: true,
        }),
        makeMatch({
          location: 'Burnout',
          snapshotId: 'snap-rose-sidearm-worm',
          kills: 18,
          deaths: 10,
          won: true,
        }),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    const typeOutcome = evaluateMapFit(typeCtx, { kineticType: 'Pulse Rifle' });
    expect(typeOutcome.status).toBe('ready');
    if (typeOutcome.status === 'ready') {
      expect(typeOutcome.insight.maps[0]?.pivot).toMatchObject({
        kind: 'weaponType',
        id: 'Hand Cannon',
        slot: 'kinetic',
        games: 2,
      });
    }

    const exoticCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Cauldron',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 8,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location: 'Cauldron',
          snapshotId: 'snap-ace-sidearm-worm',
          kills: 17,
          deaths: 10,
          won: true,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    const exoticOutcome = evaluateMapFit(exoticCtx, { exoticArmor: '9001' });
    expect(exoticOutcome.status).toBe('ready');
    if (exoticOutcome.status === 'ready') {
      expect(exoticOutcome.insight.maps[0]?.pivot).toMatchObject({
        kind: 'exoticArmor',
        id: '9002',
        name: 'Wormhusk Crown',
      });
    }

    const comboOutcome = evaluateMapFit(exoticCtx, {
      kinetic: '1001',
      exoticArmor: '9001',
    });
    expect(comboOutcome.status).toBe('ready');
    if (comboOutcome.status === 'ready') {
      expect(comboOutcome.insight.maps[0]?.pivot).toMatchObject({
        kind: 'loadout',
        id: 'snap-ace-sidearm-worm',
      });
    }

    const unattributedCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Exodus Blue',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 6,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location: 'Exodus Blue',
          snapshotId: undefined,
          snapshotConfidence: undefined,
          kills: 20,
          deaths: 10,
          won: true,
          weaponKills: undefined,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    expect(evaluateMapFit(unattributedCtx, { kinetic: '1001' })).toEqual({
      status: 'insufficient_sample',
      gap: {
        code: 'no_eligible_maps',
        minGearGamesRequired: 3,
        minOtherGamesRequired: 2,
      },
    });
  });

  it('composes all three evaluators via evaluateAnchorGear and formats identical empty-state notices', () => {
    const lowCtx = createEvaluationContext({
      matches: [
        ...makeBatch(5, () => ({
          location: 'Javelin-4',
          snapshotId: 'snap-ace-matador-stomp',
        })),
        ...makeBatch(2, () => ({
          location: 'Burnout',
          snapshotId: 'snap-ace-sidearm-worm',
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const scope = { kinetic: '1001' };
    const report = evaluateAnchorGear(lowCtx, scope);
    const label = resolveAnchorDisplayLabel(lowCtx, scope);
    expect(label).toBe('Ace of Spades');
    expect(report.companionPairing.status).toBe('insufficient_sample');
    expect(report.exoticPairing.status).toBe('insufficient_sample');
    expect(report.mapFit.status).toBe('insufficient_sample');

    if (
      report.companionPairing.status === 'insufficient_sample' &&
      report.exoticPairing.status === 'insufficient_sample' &&
      report.mapFit.status === 'insufficient_sample'
    ) {
      expect([
        formatCompanionPairingGap(report.companionPairing.gap),
        formatExoticPairingGap(label, report.exoticPairing.gap),
        formatMapFitGap(label, report.mapFit.gap),
      ]).toEqual([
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
    }
  });

  it('indexes unnamed trait perks under UNNAMED_TRAIT_PERK_KEY and keeps companion anchor labels weapon-specific', () => {
    const unnamedPerkSnap: TelemetrySnapshotSummary = {
      id: 'snap-unnamed-perk',
      name: 'Unnamed Perk Build',
      isFocused: false,
      kinetic: {
        ...WEAPONS['1001'],
        traitPerks: [{ hash: 777n, name: '   ' }],
      },
      energy: WEAPONS['2002'],
      exoticArmor: STOMPEES,
    };
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(5, () => ({
          snapshotId: 'snap-unnamed-perk',
          kills: 15,
          deaths: 10,
          won: true,
        })),
        ...makeBatch(5, () => ({
          snapshotId: 'snap-ace-beloved-stomp',
          kills: 10,
          deaths: 10,
          won: false,
        })),
      ],
      snapshots: {
        ...SNAPSHOTS,
        'snap-unnamed-perk': unnamedPerkSnap,
      },
      weapons: WEAPONS,
    });

    expect(getTraitPerkFilterKey('   ')).toBe(UNNAMED_TRAIT_PERK_KEY);
    expect(
      selectScopedMatches(ctx, { traitPerk: UNNAMED_TRAIT_PERK_KEY }),
    ).toHaveLength(5);
    expect(
      resolveAnchorDisplayLabel(ctx, { traitPerk: UNNAMED_TRAIT_PERK_KEY }),
    ).toBe('Unknown Perk');

    const outcome = evaluateCompanionPairing(ctx, {
      kinetic: '1001',
      exoticArmor: '9001',
    });
    expect(outcome.status).toBe('ready');
    if (outcome.status === 'ready') {
      expect(outcome.insight.anchor).toEqual({
        slot: 'kinetic',
        weaponHash: '1001',
      });
      expect(resolveCompanionAnchorLabel(ctx, outcome.insight.anchor)).toBe(
        'Ace of Spades',
      );
      expect(
        resolveAnchorDisplayLabel(ctx, {
          kinetic: '1001',
          exoticArmor: '9001',
        }),
      ).toBe('Ace of Spades + St0mp-EE5');
    }
  });

  it('uses sortFallbacks when breaking ties for unnamed weapons and keeps primary snapshot eligibility for loadout pivots', () => {
    const unnamedEnergy = {
      itemHash: 2999n,
      name: '',
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
      bucketHash: BigInt(EnergyBucket),
    };
    const tieSnapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-named-ace': {
        id: 'snap-named-ace',
        name: 'Ace Named Energy',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: { ...WEAPONS['2002'], name: 'Ace Partner' },
      },
      'snap-unnamed-energy': {
        id: 'snap-unnamed-energy',
        name: 'Ace Unnamed Energy',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: unnamedEnergy,
      },
      'snap-archived-only': {
        id: 'snap-archived-only',
        name: 'Archived Build',
        isFocused: false,
        kinetic: WEAPONS['1002'],
        energy: WEAPONS['2001'],
      },
    };
    const tieCtx = createEvaluationContext(
      {
        matches: [
          ...makeBatch(5, (idx) => ({
            location: 'Cauldron',
            snapshotId: 'snap-named-ace',
            kills: 15,
            deaths: 10,
            won: idx < 3,
          })),
          ...makeBatch(5, (idx) => ({
            location: 'Cauldron',
            snapshotId: 'snap-unnamed-energy',
            kills: 15,
            deaths: 10,
            won: idx < 3,
          })),
        ],
        snapshots: tieSnapshots,
        weapons: {
          ...WEAPONS,
          '2999': unnamedEnergy,
        },
      },
      DEFAULT_THRESHOLDS,
      {
        weapon: 'Unknown Weapon',
        exoticArmor: 'Unknown Exotic Armor',
        loadout: 'Loadout',
      },
    );

    const tieOutcome = evaluateCompanionPairing(tieCtx, { kinetic: '1001' });
    expect(tieOutcome.status).toBe('ready');
    if (tieOutcome.status === 'ready') {
      expect(tieOutcome.insight.top.name).toBe('Ace Partner');
      expect(tieOutcome.insight.alternatives[0]?.name).toBe('');
    }

    const archivedPivotCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Cauldron',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 7,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location: 'Cauldron',
          snapshotId: 'snap-omitted-primary',
          originalSnapshotId: 'snap-archived-only',
          kills: 20,
          deaths: 10,
          won: true,
        })),
      ],
      snapshots: {
        ...SNAPSHOTS,
        'snap-archived-only': tieSnapshots['snap-archived-only'],
      },
      weapons: WEAPONS,
    });

    const archivedPivot = evaluateMapFit(archivedPivotCtx, {
      kinetic: '1001',
      energy: '2002',
    });
    expect(archivedPivot.status).toBe('ready');
    if (archivedPivot.status === 'ready') {
      expect(archivedPivot.insight.maps[0]?.pivot).toMatchObject({
        kind: 'weapon',
        id: '1002',
      });
    }

    const focusCtx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Javelin-4',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 7,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location: 'Javelin-4',
          snapshotId: 'snap-multimach-sidearm-stomp',
          kills: 19,
          deaths: 10,
          won: true,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });
    const focusMapFit = evaluateMapFit(focusCtx, {
      snapshotId: 'snap-ace-matador-stomp',
    });
    expect(focusMapFit.status).toBe('ready');
    if (focusMapFit.status === 'ready') {
      expect(focusMapFit.insight.maps[0]?.pivot).toMatchObject({
        kind: 'loadout',
        id: 'snap-multimach-sidearm-stomp',
      });
    }
  });

  it('keeps the first sample sort label separately from display-name backfill on tied weapon, Exotic, and pairing candidates', () => {
    const fallbackOpts = {
      weapon: 'Unknown Weapon',
      exoticArmor: 'Unknown Exotic Armor',
      loadout: 'Loadout',
    };
    const unnamedWeapon = {
      itemHash: 1999n,
      name: '',
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
      bucketHash: BigInt(KineticBucket),
    };
    const aceLaterWeapon = {
      ...unnamedWeapon,
      name: 'Ace',
    };
    const belovedKinetic = {
      itemHash: 1888n,
      name: 'Beloved',
      itemTypeDisplayName: 'Sniper Rifle',
      tierType: 5,
      bucketHash: BigInt(KineticBucket),
    };
    const unnamedExotic = {
      ...STOMPEES,
      itemHash: 9999n,
      name: '',
    };
    const alphaLaterExotic = {
      ...unnamedExotic,
      name: 'Alpha Exotic',
    };
    const belovedExotic = {
      ...WORMHUSK,
      itemHash: 9888n,
      name: 'Beloved Exotic',
    };
    const unnamedEnergy = {
      ...WEAPONS['2002'],
      itemHash: 2888n,
      name: '',
    };
    const aceLaterEnergy = {
      ...unnamedEnergy,
      name: 'Ace Energy',
    };
    const belovedEnergy = {
      ...WEAPONS['2003'],
      itemHash: 2777n,
      name: 'Beloved Energy',
    };

    const customSnaps: Record<string, TelemetrySnapshotSummary> = {
      'snap-anchor': {
        id: 'snap-anchor',
        name: 'Anchor',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: WEAPONS['2001'],
        exoticArmor: STOMPEES,
      },
      'snap-w-blank': {
        id: 'snap-w-blank',
        name: 'W Blank',
        isFocused: false,
        kinetic: unnamedWeapon,
        energy: unnamedEnergy,
        exoticArmor: unnamedExotic,
      },
      'snap-w-named': {
        id: 'snap-w-named',
        name: 'W Named',
        isFocused: false,
        kinetic: aceLaterWeapon,
        energy: aceLaterEnergy,
        exoticArmor: alphaLaterExotic,
      },
      'snap-w-beloved': {
        id: 'snap-w-beloved',
        name: 'W Beloved',
        isFocused: false,
        kinetic: belovedKinetic,
        energy: belovedEnergy,
        exoticArmor: belovedExotic,
      },
      'snap-p-blank': {
        id: 'snap-p-blank',
        name: 'P Blank',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: unnamedEnergy,
        exoticArmor: unnamedExotic,
      },
      'snap-p-named': {
        id: 'snap-p-named',
        name: 'P Named',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: aceLaterEnergy,
        exoticArmor: alphaLaterExotic,
      },
      'snap-p-beloved': {
        id: 'snap-p-beloved',
        name: 'P Beloved',
        isFocused: false,
        kinetic: WEAPONS['1001'],
        energy: belovedEnergy,
        exoticArmor: belovedExotic,
      },
    };

    const ctx = createEvaluationContext(
      {
        matches: [
          ...makeBatch(3, () => ({
            location: 'Cauldron',
            snapshotId: 'snap-anchor',
            kills: 6,
            deaths: 10,
            won: false,
          })),
          makeMatch({
            location: 'Cauldron',
            snapshotId: 'snap-w-blank',
            kills: 15,
            deaths: 10,
            won: true,
          }),
          makeMatch({
            location: 'Cauldron',
            snapshotId: 'snap-w-named',
            kills: 15,
            deaths: 10,
            won: true,
          }),
          ...makeBatch(2, () => ({
            location: 'Cauldron',
            snapshotId: 'snap-w-beloved',
            kills: 15,
            deaths: 10,
            won: true,
          })),
          ...makeBatch(2, (idx) => ({
            location: 'Javelin-4',
            snapshotId: 'snap-p-blank',
            kills: 15,
            deaths: 10,
            won: idx < 1,
          })),
          ...makeBatch(3, (idx) => ({
            location: 'Javelin-4',
            snapshotId: 'snap-p-named',
            kills: 15,
            deaths: 10,
            won: idx < 2,
          })),
          ...makeBatch(5, (idx) => ({
            location: 'Javelin-4',
            snapshotId: 'snap-p-beloved',
            kills: 15,
            deaths: 10,
            won: idx < 3,
          })),
        ],
        snapshots: customSnaps,
        weapons: WEAPONS,
      },
      DEFAULT_THRESHOLDS,
      fallbackOpts,
    );

    const weaponPivot = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(weaponPivot.status).toBe('ready');
    if (weaponPivot.status === 'ready') {
      expect(weaponPivot.insight.maps[0]?.pivot?.id).toBe('1888');
    }

    const exoticPivot = evaluateMapFit(ctx, { exoticArmor: '9001' });
    expect(exoticPivot.status).toBe('ready');
    if (exoticPivot.status === 'ready') {
      expect(exoticPivot.insight.maps[0]?.pivot?.id).toBe('9888');
    }

    const pairing = evaluateCompanionPairing(ctx, { kinetic: '1001' });
    expect(pairing.status).toBe('ready');
    if (pairing.status === 'ready') {
      expect(pairing.insight.top.itemHash).toBe('2777');
    }
  });

  it('does not flag high-win-rate maps as weak solely on a borderline K/D dip', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 103,
          deaths: 100,
          won: true,
        })),
        ...makeBatch(2, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-multimach-sidearm-stomp',
          kills: 247,
          deaths: 100,
          won: idx === 0,
        })),
        ...makeBatch(10, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-rose-sidearm-worm',
          kills: idx < 2 ? 105 : 104,
          deaths: 100,
          won: idx < 4,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(outcome).toEqual({ status: 'no_finding', evaluatedGames: 1 });
  });

  it('does not flag an undefeated build on a borderline K/D dip even against a high-win-rate baseline', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 103,
          deaths: 100,
          won: true,
        })),
        ...makeBatch(10, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-rose-sidearm-worm',
          kills: 129,
          deaths: 100,
          won: idx < 9,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(outcome).toEqual({ status: 'no_finding', evaluatedGames: 1 });
  });

  it('rejects high-K/D pivot candidates whose win rate is significantly worse than the active build', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(5, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 10,
          deaths: 10,
          won: idx < 4,
        })),
        ...makeBatch(2, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-multimach-sidearm-stomp',
          kills: 25,
          deaths: 10,
          won: idx === 0,
        })),
        ...makeBatch(10, (idx) => ({
          location: 'Eventide Labs',
          snapshotId: 'snap-rose-sidearm-worm',
          kills: 14,
          deaths: 10,
          won: idx < 8,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    expect(outcome.insight.maps[0]?.pivot).toMatchObject({
      kind: 'weapon',
      id: '1003',
      name: 'Rose',
      winPct: 80,
    });
  });

  it('still flags maps with a steep win-rate drop even when K/D holds steady', () => {
    const ctx = createEvaluationContext({
      matches: [
        ...makeBatch(3, () => ({
          location: 'Altar of Flame',
          snapshotId: 'snap-ace-matador-stomp',
          kills: 15,
          deaths: 10,
          won: false,
        })),
        ...makeBatch(3, () => ({
          location: 'Altar of Flame',
          snapshotId: 'snap-rose-sidearm-worm',
          kills: 15,
          deaths: 10,
          won: true,
        })),
      ],
      snapshots: SNAPSHOTS,
      weapons: WEAPONS,
    });

    const outcome = evaluateMapFit(ctx, { kinetic: '1001' });
    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    expect(outcome.insight.maps[0]).toMatchObject({
      location: 'Altar of Flame',
      kdDelta: 0,
      winPctDelta: -50,
      pivot: expect.objectContaining({
        kind: 'weapon',
        id: '1003',
        winPct: 100,
      }),
    });
  });
});
