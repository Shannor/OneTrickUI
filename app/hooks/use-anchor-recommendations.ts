import { useMemo } from 'react';
import type {
  GameMode,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import {
  type AnchorInsightGapReason,
  FALLBACK_EXOTIC_ARMOR_NAME,
  FALLBACK_LOADOUT_NAME,
  FALLBACK_PERK_NAME,
  FALLBACK_WEAPON_NAME,
  type MetricsAnchorGearInsights,
  formatCompanionPairingGap,
  formatExoticPairingGap,
  formatMapFitGap,
  formatMapFitNoFinding,
  resolveAnchorDisplayLabel,
  resolveCompanionAnchorLabel,
  resolveDisplayExoticName,
  resolveDisplayPivotName,
  resolveDisplayWeaponName,
} from '~/components/metrics-anchor-insights/insight-formatters';
import {
  type GearFilterSelection,
  type GearFrameFilter,
  hasActiveGearFilter,
} from '~/lib/gear-filters';
import type { CustomTimeWindow } from '~/lib/metrics';
import {
  type ArchetypeFrameKey,
  DEFAULT_THRESHOLDS,
  type GearScope,
  type NormalizedTraitPerk,
  UNNAMED_TRAIT_PERK_KEY,
  type WeaponRollCandidate,
  type WeaponRollComparisonEvaluation,
  createEvaluationContext,
  evaluateAnchorGear,
  evaluateArchetype,
  evaluateWeaponRollComparison,
  selectScopedMatches,
} from '~/lib/recommendations';

const METRICS_SORT_FALLBACKS = {
  weapon: FALLBACK_WEAPON_NAME,
  exoticArmor: FALLBACK_EXOTIC_ARMOR_NAME,
  loadout: FALLBACK_LOADOUT_NAME,
} as const;

function toTraitPerkScopeKey(rawPerk?: string): string | undefined {
  const trimmed = rawPerk?.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.toLowerCase() === FALLBACK_PERK_NAME.toLowerCase()) {
    return UNNAMED_TRAIT_PERK_KEY;
  }
  return trimmed;
}

function normalizeDisplayPerk(perk: NormalizedTraitPerk): NormalizedTraitPerk {
  if (perk.name) {
    return perk;
  }
  return { ...perk, name: FALLBACK_PERK_NAME };
}

function normalizeRollCandidate(
  candidate: WeaponRollCandidate,
): WeaponRollCandidate {
  return {
    ...candidate,
    traitPerks: candidate.traitPerks.map(normalizeDisplayPerk),
    differentiatingPerks:
      candidate.differentiatingPerks.map(normalizeDisplayPerk),
  };
}

export function toGearScope(
  filters: Partial<GearFilterSelection>,
  timeWindow?: CustomTimeWindow,
  gameMode?: GameMode,
): GearScope {
  return {
    kinetic: filters.kinetic || undefined,
    kineticType: filters.kineticType || undefined,
    energy: filters.energy || undefined,
    energyType: filters.energyType || undefined,
    power: filters.power || undefined,
    powerType: filters.powerType || undefined,
    intrinsicFrame: filters.intrinsicFrame || undefined,
    kineticFrame: filters.kineticFrame || undefined,
    energyFrame: filters.energyFrame || undefined,
    powerFrame: filters.powerFrame || undefined,
    exoticArmor: filters.exoticArmor || undefined,
    traitPerk: toTraitPerkScopeKey(filters.traitPerk),
    weaponRoll: filters.weaponRoll || undefined,
    gameMode,
    timeWindow: timeWindow
      ? {
          startMs: new Date(timeWindow.start).getTime(),
          endMs: new Date(timeWindow.end).getTime(),
        }
      : undefined,
  };
}

export interface UseAnchorRecommendationsParams {
  matches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  hasWeaponTelemetry?: boolean;
  filters: GearFilterSelection;
  timeWindow: CustomTimeWindow;
  gameMode?: GameMode;
  frameComparison?: GearFrameFilter & { name: string };
}

export interface AnchorRecommendationsResult {
  anchorInsights: MetricsAnchorGearInsights | undefined;
  rollComparison: WeaponRollComparisonEvaluation;
}

export function useAnchorRecommendations({
  matches,
  snapshots,
  weapons,
  hasWeaponTelemetry,
  filters,
  timeWindow,
  gameMode,
  frameComparison,
}: UseAnchorRecommendationsParams): AnchorRecommendationsResult {
  const ctx = useMemo(
    () =>
      createEvaluationContext(
        {
          matches,
          snapshots,
          weapons,
          hasWeaponTelemetry,
        },
        DEFAULT_THRESHOLDS,
        METRICS_SORT_FALLBACKS,
      ),
    [matches, snapshots, weapons, hasWeaponTelemetry],
  );

  const scope = useMemo(
    () => toGearScope(filters, timeWindow, gameMode),
    [filters, timeWindow, gameMode],
  );

  const anchorInsights = useMemo<MetricsAnchorGearInsights | undefined>(() => {
    if (!hasActiveGearFilter(filters)) {
      return undefined;
    }
    const scopedMatches = selectScopedMatches(ctx, scope);
    if (scopedMatches.length === 0) {
      return undefined;
    }

    const frameKey = frameComparison?.key as ArchetypeFrameKey | undefined;
    const archetype = evaluateArchetype(ctx, scope, frameKey);
    const anchorLabel =
      frameComparison?.name || resolveAnchorDisplayLabel(ctx, scope);
    const report = evaluateAnchorGear(ctx, scope);

    const unmetReasons: AnchorInsightGapReason[] = [];
    let companionPairing: MetricsAnchorGearInsights['companionPairing'];
    let exoticPairing: MetricsAnchorGearInsights['exoticPairing'];
    let mapFit: MetricsAnchorGearInsights['mapFit'];

    if (!archetype) {
      if (report.companionPairing.status === 'ready') {
        const insight = report.companionPairing.insight;
        companionPairing = {
          ...insight,
          anchorLabel: resolveCompanionAnchorLabel(ctx, insight.anchor),
          top: {
            ...insight.top,
            name: resolveDisplayWeaponName(insight.top.name),
          },
          alternatives: insight.alternatives.map((item) => ({
            ...item,
            name: resolveDisplayWeaponName(item.name),
          })),
        };
      } else if (report.companionPairing.status === 'insufficient_sample') {
        unmetReasons.push(
          formatCompanionPairingGap(report.companionPairing.gap),
        );
      }
    }

    if (report.exoticPairing.status === 'ready') {
      const insight = report.exoticPairing.insight;
      exoticPairing = {
        ...insight,
        anchorLabel,
        top: {
          ...insight.top,
          name: resolveDisplayExoticName(insight.top.name),
        },
        alternatives: insight.alternatives.map((item) => ({
          ...item,
          name: resolveDisplayExoticName(item.name),
        })),
      };
    } else if (report.exoticPairing.status === 'insufficient_sample') {
      unmetReasons.push(
        formatExoticPairingGap(anchorLabel, report.exoticPairing.gap),
      );
    }

    if (archetype) {
      if (archetype.maps.length > 0) {
        mapFit = {
          anchorLabel,
          maps: archetype.maps,
        };
      }
    } else if (report.mapFit.status === 'ready') {
      mapFit = {
        anchorLabel,
        maps: report.mapFit.insight.maps.map((issue) => ({
          ...issue,
          pivot: issue.pivot
            ? {
                ...issue.pivot,
                name: resolveDisplayPivotName(issue.pivot),
              }
            : undefined,
        })),
      };
    } else if (report.mapFit.status === 'insufficient_sample') {
      unmetReasons.push(formatMapFitGap(anchorLabel, report.mapFit.gap));
    } else if (report.mapFit.status === 'no_finding') {
      unmetReasons.push(
        formatMapFitNoFinding(anchorLabel, report.mapFit.evaluatedGames),
      );
    }

    return {
      anchorLabel,
      matchCount: scopedMatches.length,
      companionPairing,
      exoticPairing,
      mapFit,
      archetype,
      unmetReasons,
    };
  }, [ctx, scope, filters, frameComparison]);

  const rollComparison = useMemo<WeaponRollComparisonEvaluation>(() => {
    const raw = evaluateWeaponRollComparison(ctx, scope);
    if (raw.status !== 'ready') {
      return raw;
    }
    return {
      status: 'ready',
      insight: {
        ...raw.insight,
        weaponName: resolveDisplayWeaponName(raw.insight.weaponName),
        sharedTraitPerks:
          raw.insight.sharedTraitPerks.map(normalizeDisplayPerk),
        top: normalizeRollCandidate(raw.insight.top),
        alternatives: raw.insight.alternatives.map(normalizeRollCandidate),
        threeVsThreeWinner: raw.insight.threeVsThreeWinner
          ? {
              ...raw.insight.threeVsThreeWinner,
              candidate: normalizeRollCandidate(
                raw.insight.threeVsThreeWinner.candidate,
              ),
            }
          : undefined,
        sixVsSixWinner: raw.insight.sixVsSixWinner
          ? {
              ...raw.insight.sixVsSixWinner,
              candidate: normalizeRollCandidate(
                raw.insight.sixVsSixWinner.candidate,
              ),
            }
          : undefined,
      },
    };
  }, [ctx, scope]);

  return { anchorInsights, rollComparison };
}
