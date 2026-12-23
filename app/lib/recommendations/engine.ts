import { getScopedMatchKillTotals } from './attribution';
import {
  type CompanionPairingGap,
  type CompanionWeaponPairingInsight,
  evaluateCompanionPairing,
} from './companion-pairing';
import { selectScopedMatches } from './context';
import {
  type ExoticArmorPairingInsight,
  type ExoticPairingGap,
  evaluateExoticPairing,
} from './exotic-pairing';
import {
  type GearMapFitInsight,
  type MapFitGap,
  evaluateMapFit,
} from './map-fit';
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
): EvaluationOutcome<TInsight, never> {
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
  const snapshotId = scope.snapshotId?.trim();
  const isFocusScope = Boolean(snapshotId);
  const requiredGames = isFocusScope
    ? ctx.thresholds.focusCalibrationGames
    : ctx.thresholds.minPairingGames;

  if (matches.length === 0) {
    if (snapshotId && ctx.snapshots[snapshotId]?.isFocused) {
      return insufficientSample(
        createSampleGap({
          code: 'calibration_incomplete',
          currentGames: 0,
          requiredGames,
          candidateCount: 1,
          qualifyingCount: 0,
          requiredCandidates: 1,
        }),
      );
    }
    return notApplicable();
  }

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
    const scopedKills = getScopedMatchKillTotals(match, scope);
    addMatchToAccumulator(overallAcc, match);
    weaponKills += scopedKills.weaponKills;
    precisionKills += scopedKills.precisionKills;

    if (match.modeBucket === 'threeVsThree') {
      addKillSample(
        threeVsThreeAcc,
        match,
        scopedKills.weaponKills,
        scopedKills.precisionKills,
      );
    } else if (match.modeBucket === 'sixVsSix') {
      addKillSample(
        sixVsSixAcc,
        match,
        scopedKills.weaponKills,
        scopedKills.precisionKills,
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

export const DEFAULT_ANCHOR_GEAR_EVALUATORS: AnchorGearEvaluators<
  CompanionWeaponPairingInsight,
  ExoticArmorPairingInsight,
  GearMapFitInsight,
  CompanionPairingGap,
  ExoticPairingGap,
  MapFitGap
> = {
  companionPairing: evaluateCompanionPairing,
  exoticPairing: evaluateExoticPairing,
  mapFit: evaluateMapFit,
};

export interface AnchorGearEvaluatorOverrides {
  readonly companionPairing?: Evaluator<GearScope, unknown, unknown>;
  readonly exoticPairing?: Evaluator<GearScope, unknown, unknown>;
  readonly mapFit?: Evaluator<GearScope, unknown, unknown>;
}

type EvaluatorOutcomeOf<TOverride, TDefault> =
  TOverride extends Evaluator<GearScope, infer TInsight, infer TGap>
    ? EvaluationOutcome<TInsight, TGap>
    : TDefault;

export interface ResolvedAnchorGearReport<
  TOverrides extends AnchorGearEvaluatorOverrides,
> {
  readonly companionPairing: EvaluatorOutcomeOf<
    TOverrides['companionPairing'],
    EvaluationOutcome<CompanionWeaponPairingInsight, CompanionPairingGap>
  >;
  readonly exoticPairing: EvaluatorOutcomeOf<
    TOverrides['exoticPairing'],
    EvaluationOutcome<ExoticArmorPairingInsight, ExoticPairingGap>
  >;
  readonly mapFit: EvaluatorOutcomeOf<
    TOverrides['mapFit'],
    EvaluationOutcome<GearMapFitInsight, MapFitGap>
  >;
}

export type DefaultAnchorGearReport = ResolvedAnchorGearReport<
  Record<never, never>
>;

export interface OptionalAnchorGearReport<
  TOverrides extends AnchorGearEvaluatorOverrides,
> {
  readonly companionPairing:
    | ResolvedAnchorGearReport<TOverrides>['companionPairing']
    | DefaultAnchorGearReport['companionPairing'];
  readonly exoticPairing:
    | ResolvedAnchorGearReport<TOverrides>['exoticPairing']
    | DefaultAnchorGearReport['exoticPairing'];
  readonly mapFit:
    | ResolvedAnchorGearReport<TOverrides>['mapFit']
    | DefaultAnchorGearReport['mapFit'];
}

export function evaluateAnchorGear(
  ctx: EvaluationContext,
  scope: GearScope,
): DefaultAnchorGearReport;
export function evaluateAnchorGear<
  TOverrides extends AnchorGearEvaluatorOverrides,
>(
  ctx: EvaluationContext,
  scope: GearScope,
  evaluators: TOverrides,
): ResolvedAnchorGearReport<TOverrides>;
export function evaluateAnchorGear<
  TOverrides extends AnchorGearEvaluatorOverrides,
>(
  ctx: EvaluationContext,
  scope: GearScope,
  evaluators: TOverrides | undefined,
): OptionalAnchorGearReport<TOverrides>;
export function evaluateAnchorGear(
  ctx: EvaluationContext,
  scope: GearScope,
  evaluators?: AnchorGearEvaluatorOverrides,
) {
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
