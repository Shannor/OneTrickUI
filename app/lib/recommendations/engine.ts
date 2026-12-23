import { selectScopedMatches } from './context';
import {
  addKillSample,
  addMatchToAccumulator,
  computeCritKillPct,
  createAccumulator,
  createKillAccumulator,
  summarizeAccumulator,
  summarizeKillStats,
} from './stats';
import type {
  AnchorGearEvaluators,
  AnchorGearReport,
  EvaluationContext,
  EvaluationOutcome,
  Evaluator,
  GearScope,
  SampleGap,
  SampleGapCode,
  ScopePerformanceInsight,
} from './types';

export function ready<TInsight>(
  insight: TInsight,
): EvaluationOutcome<TInsight> {
  return { status: 'ready', insight };
}

export function noFinding(
  evaluatedGames: number,
): EvaluationOutcome<never, never> {
  return { status: 'no_finding', evaluatedGames };
}

export function insufficientSample<TGap = SampleGap>(
  gap: TGap,
): EvaluationOutcome<never, TGap> {
  return { status: 'insufficient_sample', gap };
}

export function notApplicable(): EvaluationOutcome<never, never> {
  return { status: 'not_applicable' };
}

export function createSampleGap(params: {
  code: SampleGapCode;
  currentGames: number;
  requiredGames: number;
  candidateCount?: number;
  qualifyingCount?: number;
  requiredCandidates?: number;
  secondaryGames?: number;
  detailCounts?: Readonly<Record<string, number>>;
}): SampleGap {
  const gap: SampleGap = {
    code: params.code,
    currentGames: params.currentGames,
    requiredGames: params.requiredGames,
    candidateCount: params.candidateCount ?? 0,
    qualifyingCount: params.qualifyingCount ?? 0,
    requiredCandidates: params.requiredCandidates ?? 0,
  };
  if (params.secondaryGames !== undefined) {
    return {
      ...gap,
      secondaryGames: params.secondaryGames,
      ...(params.detailCounts ? { detailCounts: params.detailCounts } : {}),
    };
  }
  if (params.detailCounts) {
    return { ...gap, detailCounts: params.detailCounts };
  }
  return gap;
}

export function evaluateScopePerformance(
  ctx: EvaluationContext,
  scope: GearScope,
): EvaluationOutcome<ScopePerformanceInsight> {
  const matches = selectScopedMatches(ctx, scope);
  if (matches.length === 0) {
    return notApplicable();
  }

  const isFocusScope = Boolean(scope.snapshotId?.trim());
  const requiredGames = isFocusScope
    ? ctx.thresholds.focusCalibrationGames
    : ctx.thresholds.minPairingGames;

  if (matches.length < requiredGames) {
    return insufficientSample(
      createSampleGap({
        code: isFocusScope ? 'calibration_incomplete' : 'insufficient_samples',
        currentGames: matches.length,
        requiredGames,
        candidateCount: 1,
        qualifyingCount: 0,
        requiredCandidates: 1,
      }),
    );
  }

  const overallAcc = createAccumulator();
  const threeVsThreeAcc = createKillAccumulator();
  const sixVsSixAcc = createKillAccumulator();
  let weaponKills = 0;
  let precisionKills = 0;

  for (const match of matches) {
    addMatchToAccumulator(overallAcc, match);
    weaponKills += match.totalWeaponKills;
    precisionKills += match.totalPrecisionKills;

    if (match.modeBucket === 'threeVsThree') {
      addKillSample(
        threeVsThreeAcc,
        match,
        match.totalWeaponKills,
        match.totalPrecisionKills,
      );
    } else if (match.modeBucket === 'sixVsSix') {
      addKillSample(
        sixVsSixAcc,
        match,
        match.totalWeaponKills,
        match.totalPrecisionKills,
      );
    }
  }

  return ready({
    overall: summarizeAccumulator(overallAcc),
    threeVsThree: summarizeKillStats(threeVsThreeAcc, 'threeVsThree'),
    sixVsSix: summarizeKillStats(sixVsSixAcc, 'sixVsSix'),
    weaponKills,
    precisionKills,
    critKillPct: computeCritKillPct(precisionKills, weaponKills),
  });
}

const unimplementedEvaluator: Evaluator<GearScope, never> = () =>
  notApplicable();

export const DEFAULT_ANCHOR_GEAR_EVALUATORS: AnchorGearEvaluators<
  never,
  never,
  never
> = {
  companionPairing: unimplementedEvaluator,
  exoticPairing: unimplementedEvaluator,
  mapFit: unimplementedEvaluator,
};

export function evaluateAnchorGear<
  TCompanion = unknown,
  TExotic = unknown,
  TMapFit = unknown,
>(
  ctx: EvaluationContext,
  scope: GearScope,
  evaluators?: Partial<AnchorGearEvaluators<TCompanion, TExotic, TMapFit>>,
): AnchorGearReport<TCompanion, TExotic, TMapFit> {
  const companionPairing =
    evaluators?.companionPairing ??
    DEFAULT_ANCHOR_GEAR_EVALUATORS.companionPairing;
  const exoticPairing =
    evaluators?.exoticPairing ?? DEFAULT_ANCHOR_GEAR_EVALUATORS.exoticPairing;
  const mapFit = evaluators?.mapFit ?? DEFAULT_ANCHOR_GEAR_EVALUATORS.mapFit;

  return {
    companionPairing: companionPairing(ctx, scope),
    exoticPairing: exoticPairing(ctx, scope),
    mapFit: mapFit(ctx, scope),
  };
}

export function runEvaluators<
  TScope,
  TEvaluators extends Record<string, Evaluator<TScope, unknown, unknown>>,
>(
  ctx: EvaluationContext,
  scope: TScope,
  evaluators: TEvaluators,
): { [K in keyof TEvaluators]: ReturnType<TEvaluators[K]> } {
  const results = {} as {
    [K in keyof TEvaluators]: ReturnType<TEvaluators[K]>;
  };
  for (const key of Object.keys(evaluators) as Array<keyof TEvaluators>) {
    results[key] = evaluators[key](ctx, scope) as ReturnType<
      TEvaluators[typeof key]
    >;
  }
  return results;
}
