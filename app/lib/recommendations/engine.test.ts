import { describe, expect, it } from 'vitest';
import { EnergyBucket, KineticBucket } from '~/constants/hashes';
import {
  makeCharacterTelemetry,
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import { createEvaluationContext } from './context';
import {
  evaluateAnchorGear,
  evaluateScopePerformance,
  insufficientSample,
  noFinding,
  notApplicable,
  ready,
  runEvaluators,
} from './engine';
import { DEFAULT_THRESHOLDS, type Evaluator } from './types';

const ROSE_HASH = 882778888n;
const MATADOR_HASH = 2995271001n;

function makeMatches(count: number, snapshotId: string) {
  return Array.from({ length: count }, (_, idx) =>
    makeTelemetryMatch({
      activityId: `act-${idx + 1}`,
      period: new Date(
        `2026-11-${String((idx % 20) + 1).padStart(2, '0')}T12:00:00Z`,
      ),
      estimatedGameMode: idx % 2 === 0 ? 'trials' : 'quickplay',
      kills: 10,
      deaths: 5,
      assists: 2,
      won: idx % 2 === 0,
      snapshotId,
      snapshotConfidence: 'high',
      weaponKills: { [String(ROSE_HASH)]: 4 },
      weaponPrecisionKills: { [String(ROSE_HASH)]: 3 },
    }),
  );
}

describe('recommendations/engine', () => {
  it('evaluates not_applicable, insufficient_sample, and ready outcomes across GearScope and Focus Loadouts', () => {
    const roseSnap = makeTelemetrySnapshotSummary({
      id: 'snap-focus',
      name: 'Focus Rose',
      isFocused: true,
      kinetic: makeTelemetryWeaponSummary({
        itemHash: ROSE_HASH,
        name: 'Rose',
        bucketHash: BigInt(KineticBucket),
      }),
    });

    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: makeMatches(9, 'snap-focus'),
        snapshots: { 'snap-focus': roseSnap },
      }),
    );

    expect(evaluateScopePerformance(ctx, { snapshotId: 'missing' })).toEqual({
      status: 'not_applicable',
    });

    expect(evaluateScopePerformance(ctx, { snapshotId: 'snap-focus' })).toEqual(
      {
        status: 'insufficient_sample',
        gap: {
          code: 'calibration_incomplete',
          currentGames: 9,
          requiredGames: DEFAULT_THRESHOLDS.focusCalibrationGames,
          candidateCount: 1,
          qualifyingCount: 0,
          requiredCandidates: 1,
        },
      },
    );

    const weaponOutcome = evaluateScopePerformance(ctx, {
      kinetic: String(ROSE_HASH),
    });
    expect(weaponOutcome.status).toBe('ready');
    if (weaponOutcome.status === 'ready') {
      expect(weaponOutcome.insight.overall).toMatchObject({
        games: 9,
        wins: 5,
        losses: 4,
        winPct: 56,
        kd: 2,
      });
      expect(weaponOutcome.insight.threeVsThree.games).toBe(5);
      expect(weaponOutcome.insight.sixVsSix.games).toBe(4);
      expect(weaponOutcome.insight.weaponKills).toBe(36);
      expect(weaponOutcome.insight.precisionKills).toBe(27);
      expect(weaponOutcome.insight.critKillPct).toBe(75);
    }

    const lowSampleWeapon = evaluateScopePerformance(
      createEvaluationContext(
        makeCharacterTelemetry({
          matches: makeMatches(3, 'snap-focus'),
          snapshots: { 'snap-focus': roseSnap },
        }),
      ),
      { kinetic: String(ROSE_HASH) },
    );
    expect(lowSampleWeapon).toEqual({
      status: 'insufficient_sample',
      gap: {
        code: 'insufficient_samples',
        currentGames: 3,
        requiredGames: DEFAULT_THRESHOLDS.minPairingGames,
        candidateCount: 1,
        qualifyingCount: 0,
        requiredCandidates: 1,
      },
    });
  });

  it('defaults evaluateAnchorGear slots to not_applicable and accepts injected evaluators for all outcome states', () => {
    const ctx = createEvaluationContext(makeCharacterTelemetry());

    expect(evaluateAnchorGear(ctx, {})).toEqual({
      companionPairing: { status: 'not_applicable' },
      exoticPairing: { status: 'not_applicable' },
      mapFit: { status: 'not_applicable' },
    });

    const report = evaluateAnchorGear(
      ctx,
      { kinetic: String(ROSE_HASH) },
      {
        companionPairing: () => ready({ partnerHash: '2995271001' }),
        exoticPairing: () =>
          insufficientSample({
            code: 'single_candidate',
            currentGames: 4,
            requiredGames: 5,
            candidateCount: 1,
            qualifyingCount: 0,
            requiredCandidates: 2,
          }),
        mapFit: () => noFinding(12),
      },
    );

    expect(report).toEqual({
      companionPairing: {
        status: 'ready',
        insight: { partnerHash: '2995271001' },
      },
      exoticPairing: {
        status: 'insufficient_sample',
        gap: {
          code: 'single_candidate',
          currentGames: 4,
          requiredGames: 5,
          candidateCount: 1,
          qualifyingCount: 0,
          requiredCandidates: 2,
        },
      },
      mapFit: { status: 'no_finding', evaluatedGames: 12 },
    });

    const customOverride = {
      companionPairing: () => ready({ partnerHash: '2995271001' }),
    };
    const maybeOverrides: typeof customOverride | undefined = undefined;
    const forwarded = evaluateAnchorGear(ctx, {}, maybeOverrides);
    expect(forwarded.companionPairing.status).toBe('not_applicable');

    // @ts-expect-error explicit custom override type requires passing the 3rd argument
    evaluateAnchorGear<typeof customOverride>(ctx, {});
  });

  it('composes arbitrary named evaluators through runEvaluators and returns SSR-serializable JSON shapes', () => {
    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: makeMatches(5, 'snap-1'),
        snapshots: {
          'snap-1': makeTelemetrySnapshotSummary({ id: 'snap-1', name: 'S1' }),
        },
      }),
    );

    const results = runEvaluators(
      ctx,
      { snapshotId: 'snap-1' },
      {
        perf: evaluateScopePerformance,
        skipped: () => notApplicable(),
      },
    );

    expect(results.perf.status).toBe('insufficient_sample');
    expect(results.skipped.status).toBe('not_applicable');
    expect(JSON.parse(JSON.stringify(results))).toEqual(results);
  });

  it('allows ready() inside evaluators with custom gap types and reports 0/15 for focused snapshots with zero matches', () => {
    const customEvaluator: Evaluator<
      { readonly flag: boolean },
      { readonly value: number },
      { readonly customReason: string }
    > = (_ctx, scope) =>
      scope.flag
        ? ready({ value: 42 })
        : insufficientSample({ customReason: 'disabled' });

    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: [],
        snapshots: {
          'snap-focused-empty': makeTelemetrySnapshotSummary({
            id: 'snap-focused-empty',
            name: 'New Focus',
            isFocused: true,
          }),
          'snap-unfocused-empty': makeTelemetrySnapshotSummary({
            id: 'snap-unfocused-empty',
            name: 'Old Unfocused',
            isFocused: false,
          }),
        },
      }),
    );

    expect(customEvaluator(ctx, { flag: true })).toEqual({
      status: 'ready',
      insight: { value: 42 },
    });
    expect(customEvaluator(ctx, { flag: false })).toEqual({
      status: 'insufficient_sample',
      gap: { customReason: 'disabled' },
    });

    expect(
      evaluateScopePerformance(ctx, { snapshotId: 'snap-focused-empty' }),
    ).toEqual({
      status: 'insufficient_sample',
      gap: {
        code: 'calibration_incomplete',
        currentGames: 0,
        requiredGames: DEFAULT_THRESHOLDS.focusCalibrationGames,
        candidateCount: 1,
        qualifyingCount: 0,
        requiredCandidates: 1,
      },
    });
    expect(
      evaluateScopePerformance(ctx, { snapshotId: 'snap-unfocused-empty' }),
    ).toEqual({ status: 'not_applicable' });
    expect(
      evaluateScopePerformance(ctx, { snapshotId: 'snap-unknown' }),
    ).toEqual({ status: 'not_applicable' });
  });

  it('scopes weapon kills and critKillPct to matching weapon facets while keeping snapshot scopes match-wide', () => {
    const roseWeapon = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      bucketHash: BigInt(KineticBucket),
      tierType: 5,
      weaponFrame: { hash: 1001n, name: 'Lightweight Frame' },
    });
    const matadorWeapon = makeTelemetryWeaponSummary({
      itemHash: MATADOR_HASH,
      name: 'Matador 64',
      bucketHash: BigInt(EnergyBucket),
      tierType: 5,
      weaponFrame: { hash: 2002n, name: 'Precision Frame' },
    });
    const snap = makeTelemetrySnapshotSummary({
      id: 'snap-dual',
      name: 'Dual',
      kinetic: roseWeapon,
      energy: matadorWeapon,
    });

    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: Array.from({ length: 5 }, (_, idx) =>
          makeTelemetryMatch({
            activityId: `dual-${idx + 1}`,
            snapshotId: 'snap-dual',
            snapshotConfidence: 'high',
            weaponKills: {
              [String(ROSE_HASH)]: 5,
              [String(MATADOR_HASH)]: 5,
            },
            weaponPrecisionKills: {
              [String(ROSE_HASH)]: 4,
              [String(MATADOR_HASH)]: 0,
            },
          }),
        ),
        snapshots: { 'snap-dual': snap },
        weapons: {
          [String(ROSE_HASH)]: roseWeapon,
          [String(MATADOR_HASH)]: matadorWeapon,
        },
      }),
      { ...DEFAULT_THRESHOLDS, focusCalibrationGames: 5 },
    );

    const kineticOutcome = evaluateScopePerformance(ctx, {
      kinetic: String(ROSE_HASH),
    });
    expect(kineticOutcome.status).toBe('ready');
    if (kineticOutcome.status === 'ready') {
      expect(kineticOutcome.insight.weaponKills).toBe(25);
      expect(kineticOutcome.insight.precisionKills).toBe(20);
      expect(kineticOutcome.insight.critKillPct).toBe(80);
    }

    const frameOutcome = evaluateScopePerformance(ctx, {
      kineticFrame: '1001',
    });
    expect(frameOutcome.status).toBe('ready');
    if (frameOutcome.status === 'ready') {
      expect(frameOutcome.insight.weaponKills).toBe(25);
      expect(frameOutcome.insight.precisionKills).toBe(20);
      expect(frameOutcome.insight.critKillPct).toBe(80);
    }

    const snapshotOutcome = evaluateScopePerformance(ctx, {
      snapshotId: 'snap-dual',
    });
    expect(snapshotOutcome.status).toBe('ready');
    if (snapshotOutcome.status === 'ready') {
      expect(snapshotOutcome.insight.weaponKills).toBe(50);
      expect(snapshotOutcome.insight.precisionKills).toBe(20);
      expect(snapshotOutcome.insight.critKillPct).toBe(40);
    }
  });
});
