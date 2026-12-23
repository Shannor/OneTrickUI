import { describe, expect, it } from 'vitest';
import { KineticBucket } from '~/constants/hashes';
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
import { DEFAULT_THRESHOLDS } from './types';

const ROSE_HASH = 882778888n;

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
});
