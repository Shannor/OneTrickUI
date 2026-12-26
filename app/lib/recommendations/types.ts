import type {
  ConfidenceLevel,
  GameMode,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';

export const RECOMMENDATION_WEAPON_SLOTS = [
  'kinetic',
  'energy',
  'power',
] as const;

export type RecommendationWeaponSlot =
  (typeof RECOMMENDATION_WEAPON_SLOTS)[number];

export type AnchorWeaponSlot = 'kinetic' | 'energy';

export type ModeBucket = 'threeVsThree' | 'sixVsSix';

export interface RecommendationThresholds {
  readonly minPairingGames: number;
  readonly minPairingCandidates: number;
  readonly minExoticPairingGames: number;
  readonly minExoticPairingCandidates: number;
  readonly minRollComparisonGames: number;
  readonly minRollModeSplitGames: number;
  readonly minRollCandidates: number;
  readonly minFramePairingGames: number;
  readonly minFramePairingCandidates: number;
  readonly minMapFitGearGames: number;
  readonly minMapFitBaselineOtherGames: number;
  readonly minMapPivotGames: number;
  readonly maxMapFitInsights: number;
  readonly maxComparisonAlternatives: number;
  readonly mapUnderperformKdDelta: number;
  readonly mapUnderperformWinPctDelta: number;
  readonly pivotKdTolerance: number;
  readonly pivotWinPctTolerance: number;
  readonly focusCalibrationGames: number;
}

export const DEFAULT_THRESHOLDS: RecommendationThresholds = {
  minPairingGames: 5,
  minPairingCandidates: 2,
  minExoticPairingGames: 5,
  minExoticPairingCandidates: 2,
  minRollComparisonGames: 5,
  minRollModeSplitGames: 3,
  minRollCandidates: 2,
  minFramePairingGames: 5,
  minFramePairingCandidates: 2,
  minMapFitGearGames: 3,
  minMapFitBaselineOtherGames: 2,
  minMapPivotGames: 2,
  maxMapFitInsights: 3,
  maxComparisonAlternatives: 3,
  mapUnderperformKdDelta: 0.2,
  mapUnderperformWinPctDelta: 15,
  pivotKdTolerance: 0.1,
  pivotWinPctTolerance: 10,
  focusCalibrationGames: 15,
};

export interface RawTelemetryInput {
  readonly matches: readonly TelemetryMatch[];
  readonly snapshots: Readonly<Record<string, TelemetrySnapshotSummary>>;
  readonly weapons: Readonly<Record<string, TelemetryWeaponSummary>>;
  readonly hasWeaponTelemetry?: boolean;
}

export interface TimeWindowBounds {
  readonly startMs: number;
  readonly endMs: number;
}

export interface SlotFrameScope {
  readonly slot?: RecommendationWeaponSlot;
  readonly hash: string;
}

export interface GearScope {
  readonly snapshotId?: string;
  readonly kinetic?: string;
  readonly kineticType?: string;
  readonly energy?: string;
  readonly energyType?: string;
  readonly power?: string;
  readonly powerType?: string;
  readonly intrinsicFrame?: string;
  readonly kineticFrame?: string;
  readonly energyFrame?: string;
  readonly powerFrame?: string;
  readonly exoticArmor?: string;
  readonly traitPerk?: string;
  readonly weaponRoll?: string;
  readonly location?: string;
  readonly gameMode?: GameMode;
  readonly modeBucket?: ModeBucket;
  readonly timeWindow?: TimeWindowBounds;
}

export type SampleGapCode =
  | 'no_candidates'
  | 'single_candidate'
  | 'single_qualifying_candidate'
  | 'insufficient_samples'
  | 'no_trait_telemetry'
  | 'no_eligible_maps'
  | 'calibration_incomplete';

export interface SampleGap {
  readonly code: SampleGapCode;
  readonly currentGames: number;
  readonly requiredGames: number;
  readonly candidateCount: number;
  readonly qualifyingCount: number;
  readonly requiredCandidates: number;
  readonly secondaryGames?: number;
  readonly detailCounts?: Readonly<Record<string, number>>;
}

export type EvaluationOutcome<TInsight, TGap = SampleGap> =
  | { readonly status: 'ready'; readonly insight: TInsight }
  | { readonly status: 'no_finding'; readonly evaluatedGames: number }
  | { readonly status: 'insufficient_sample'; readonly gap: TGap }
  | { readonly status: 'not_applicable' };

export type Evaluator<TScope, TInsight, TGap = SampleGap> = (
  ctx: EvaluationContext,
  scope: TScope,
) => EvaluationOutcome<TInsight, TGap>;

export interface PerformanceAccumulator {
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
}

export interface PerformanceSummary {
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly winPct: number;
  readonly kd: number;
  readonly kda: number;
}

export interface WeaponKillAccumulator extends PerformanceAccumulator {
  weaponKills: number;
  precisionKills: number;
  modes: Set<GameMode>;
}

export interface WeaponKillSummary extends PerformanceSummary {
  readonly weaponKills: number;
  readonly precisionKills: number;
  readonly critKillPct: number | null;
  readonly modes: readonly GameMode[];
}

export interface NormalizedTraitPerk {
  readonly hash: string;
  readonly name: string;
  readonly icon?: string;
}

export interface AttributedIntrinsicFrame {
  readonly hash: string;
  readonly name: string;
  readonly icon?: string;
}

export interface AttributedWeapon {
  readonly itemHash: string;
  readonly name: string;
  readonly icon?: string;
  readonly itemTypeDisplayName?: string;
  readonly tierType: number;
  readonly slot?: RecommendationWeaponSlot;
  readonly instanceId?: string;
  readonly traitPerks: readonly NormalizedTraitPerk[];
  readonly traitPerkNameKeys: readonly string[];
  readonly rollKey?: string;
  readonly intrinsicFrame?: AttributedIntrinsicFrame;
}

export interface AttributedExoticArmor {
  readonly itemHash: string;
  readonly name: string;
  readonly icon?: string;
  readonly itemTypeDisplayName?: string;
  readonly tierType: number;
  readonly perkHashes: readonly string[];
}

export interface AttributedSubclass {
  readonly itemHash: string;
  readonly name: string;
  readonly icon?: string;
}

export interface AttributedSnapshot {
  readonly id: string;
  readonly name: string;
  readonly isFocused: boolean;
  readonly focusedAtMs?: number;
  readonly kinetic?: AttributedWeapon;
  readonly energy?: AttributedWeapon;
  readonly power?: AttributedWeapon;
  readonly exoticArmor?: AttributedExoticArmor;
  readonly subclass?: AttributedSubclass;
}

export interface IndexedMatch {
  readonly index: number;
  readonly activityId: string;
  readonly periodMs: number;
  readonly location: string;
  readonly activity: string;
  readonly estimatedGameMode?: GameMode;
  readonly modeBucket?: ModeBucket;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly won: boolean;
  readonly timePlayedSeconds?: number;
  readonly sessionId?: string;
  readonly snapshotId?: string;
  readonly originalSnapshotId?: string;
  readonly snapshotConfidence?: ConfidenceLevel;
  readonly hasReliableSnapshot: boolean;
  readonly effectiveSnapshot?: TelemetrySnapshotSummary;
  readonly equippedWeapons?: readonly AttributedWeapon[];
  readonly weapons: readonly AttributedWeapon[];
  readonly exoticArmor?: AttributedExoticArmor;
  readonly subclass?: AttributedSubclass;
  readonly weaponKills: Readonly<Record<string, number>>;
  readonly weaponPrecisionKills: Readonly<Record<string, number>>;
  readonly totalWeaponKills: number;
  readonly totalPrecisionKills: number;
  readonly hasWeaponKillTelemetry: boolean;
  readonly hasPrecisionKillTelemetry: boolean;
}

export interface EvaluationIndexes {
  readonly byLocation: ReadonlyMap<string, readonly number[]>;
  readonly bySnapshotId: ReadonlyMap<string, readonly number[]>;
  readonly byOriginalSnapshotId: ReadonlyMap<string, readonly number[]>;
  readonly byWeaponHash: ReadonlyMap<string, readonly number[]>;
  readonly byExoticHash: ReadonlyMap<string, readonly number[]>;
  readonly byFrameHash: ReadonlyMap<string, readonly number[]>;
  readonly byTraitPerkKey: ReadonlyMap<string, readonly number[]>;
  readonly byRollKey: ReadonlyMap<string, readonly number[]>;
  readonly byModeBucket: ReadonlyMap<ModeBucket, readonly number[]>;
}

export interface CandidateSortFallbacks {
  readonly weapon: string;
  readonly exoticArmor: string;
  readonly loadout: string;
}

export interface EvaluationContext {
  readonly matches: readonly IndexedMatch[];
  readonly snapshots: Readonly<Record<string, TelemetrySnapshotSummary>>;
  readonly weapons: Readonly<Record<string, TelemetryWeaponSummary>>;
  readonly exoticArmor: ReadonlyMap<string, AttributedExoticArmor>;
  readonly indexes: EvaluationIndexes;
  readonly thresholds: RecommendationThresholds;
  readonly hasWeaponTelemetry: boolean;
  readonly sortFallbacks?: CandidateSortFallbacks;
}

export interface ScopePerformanceInsight {
  readonly overall: PerformanceSummary;
  readonly threeVsThree: WeaponKillSummary;
  readonly sixVsSix: WeaponKillSummary;
  readonly weaponKills: number;
  readonly precisionKills: number;
  readonly critKillPct: number | null;
}

export interface AnchorGearReport<
  TCompanion = unknown,
  TExotic = unknown,
  TMapFit = unknown,
  TCompanionGap = SampleGap,
  TExoticGap = SampleGap,
  TMapFitGap = SampleGap,
> {
  readonly companionPairing: EvaluationOutcome<TCompanion, TCompanionGap>;
  readonly exoticPairing: EvaluationOutcome<TExotic, TExoticGap>;
  readonly mapFit: EvaluationOutcome<TMapFit, TMapFitGap>;
}

export interface AnchorGearEvaluators<
  TCompanion = unknown,
  TExotic = unknown,
  TMapFit = unknown,
  TCompanionGap = SampleGap,
  TExoticGap = SampleGap,
  TMapFitGap = SampleGap,
> {
  readonly companionPairing: Evaluator<GearScope, TCompanion, TCompanionGap>;
  readonly exoticPairing: Evaluator<GearScope, TExotic, TExoticGap>;
  readonly mapFit: Evaluator<GearScope, TMapFit, TMapFitGap>;
}
