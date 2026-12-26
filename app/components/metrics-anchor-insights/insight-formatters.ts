import type {
  ArchetypeInsights,
  CompanionPairingAnchor,
  CompanionPairingGap,
  CompanionWeaponPairingInsight,
  EvaluationContext,
  ExoticArmorPairingInsight,
  ExoticPairingGap,
  GearMapFitInsight,
  GearScope,
  MapFitGap,
  MapFitPivotSuggestion,
  RecommendationWeaponSlot,
} from '~/lib/recommendations';
import {
  UNNAMED_TRAIT_PERK_KEY,
  getFrameFiltersFromScope,
  resolveWeaponNameFromContext,
} from '~/lib/recommendations';
import { cn } from '~/lib/utils';

const KILL_SHARE_DOMINANCE_GAP = 15;

export const FALLBACK_WEAPON_NAME = 'Unknown Weapon';
export const FALLBACK_EXOTIC_ARMOR_NAME = 'Unknown Exotic Armor';
export const FALLBACK_LOADOUT_NAME = 'Loadout';
export const FALLBACK_PERK_NAME = 'Unknown Perk';

export interface MetricsCompanionPairingView extends CompanionWeaponPairingInsight {
  readonly anchorLabel: string;
}

export interface MetricsExoticPairingView extends ExoticArmorPairingInsight {
  readonly anchorLabel: string;
}

export interface MetricsMapFitView extends GearMapFitInsight {
  readonly anchorLabel: string;
}

export interface AnchorInsightGapReason {
  readonly kind: 'pairing' | 'exotic' | 'mapFit';
  readonly label: string;
  readonly detail: string;
  readonly tone?: 'neutral' | 'positive';
}

export interface MetricsAnchorGearInsights {
  readonly anchorLabel: string;
  readonly matchCount: number;
  readonly companionPairing?: MetricsCompanionPairingView;
  readonly exoticPairing?: MetricsExoticPairingView;
  readonly mapFit?: MetricsMapFitView;
  readonly archetype?: ArchetypeInsights;
  readonly unmetReasons: readonly AnchorInsightGapReason[];
}

export function formatSignedPctDelta(delta: number): string {
  if (delta > 0) return `+${delta}%`;
  if (delta < 0) return `${delta}%`;
  return '0%';
}

export function formatSignedKdDelta(delta: number): string {
  if (delta > 0) return `+${delta.toFixed(2)}`;
  if (delta < 0) return delta.toFixed(2);
  return '0.00';
}

export function getSemanticDeltaClassName(delta: number): string {
  if (delta > 0) return 'text-emerald-600 dark:text-emerald-400';
  if (delta < 0) return 'text-red-600 dark:text-red-400';
  return 'text-muted-foreground';
}

export function formatMatchCountCompact(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

export function formatSlotLabel(slot: 'kinetic' | 'energy'): string {
  if (slot === 'kinetic') return 'Kinetic';
  return 'Energy';
}

export function describeKillShareSplit(
  anchorLabel: string,
  partnerName: string,
  anchorPct: number,
  partnerPct: number,
): string {
  if (anchorPct - partnerPct >= KILL_SHARE_DOMINANCE_GAP) {
    return `${anchorLabel} drives most final blows while ${partnerName} covers cleanup.`;
  }
  if (partnerPct - anchorPct >= KILL_SHARE_DOMINANCE_GAP) {
    return `${partnerName} closes most engagements alongside ${anchorLabel}.`;
  }
  return `Balanced kill split between ${anchorLabel} and ${partnerName}.`;
}

export function getInsightGridClassName(cardCount: number): string {
  if (cardCount === 1) {
    return cn('grid grid-cols-1 gap-4');
  }
  if (cardCount === 2 || cardCount === 4) {
    return cn('grid grid-cols-1 gap-4 lg:grid-cols-2');
  }
  return cn('grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3');
}

export function resolveDisplayWeaponName(name: string): string {
  return name.trim() || FALLBACK_WEAPON_NAME;
}

export function resolveDisplayExoticName(name: string): string {
  return name.trim() || FALLBACK_EXOTIC_ARMOR_NAME;
}

export function resolveDisplayPivotName(pivot: MapFitPivotSuggestion): string {
  if (pivot.name.trim()) {
    return pivot.name;
  }
  if (pivot.kind === 'exoticArmor') {
    return FALLBACK_EXOTIC_ARMOR_NAME;
  }
  if (pivot.kind === 'loadout') {
    return FALLBACK_LOADOUT_NAME;
  }
  return FALLBACK_WEAPON_NAME;
}

export function resolveCompanionAnchorLabel(
  ctx: EvaluationContext,
  anchor: CompanionPairingAnchor,
): string {
  if (anchor.weaponHash) {
    return resolveDisplayWeaponName(
      resolveWeaponNameFromContext(ctx, anchor.weaponHash),
    );
  }
  return anchor.weaponType ?? '';
}

export function resolveAnchorDisplayLabel(
  ctx: EvaluationContext,
  scope: GearScope,
): string {
  const parts: string[] = [];
  const slotEntries: Array<{
    slot: RecommendationWeaponSlot;
    hash?: string;
    type?: string;
  }> = [
    { slot: 'kinetic', hash: scope.kinetic, type: scope.kineticType },
    { slot: 'energy', hash: scope.energy, type: scope.energyType },
    { slot: 'power', hash: scope.power, type: scope.powerType },
  ];

  for (const { hash, type } of slotEntries) {
    if (hash) {
      parts.push(
        resolveDisplayWeaponName(resolveWeaponNameFromContext(ctx, hash)),
      );
    } else if (type) {
      parts.push(type);
    }
  }

  if (scope.exoticArmor) {
    const exoticName = ctx.exoticArmor.get(scope.exoticArmor)?.name ?? '';
    parts.push(resolveDisplayExoticName(exoticName));
  }

  if (scope.traitPerk) {
    parts.push(
      scope.traitPerk === UNNAMED_TRAIT_PERK_KEY
        ? FALLBACK_PERK_NAME
        : scope.traitPerk,
    );
  } else if (scope.weaponRoll && parts.length === 0) {
    parts.push('Selected Roll');
  }

  if (parts.length === 0 && getFrameFiltersFromScope(scope).length > 0) {
    return 'Selected Frame';
  }

  return parts.join(' + ');
}

export function formatCompanionPairingGap(
  gap: CompanionPairingGap,
): AnchorInsightGapReason {
  const partnerSlotLabel = gap.partnerSlot === 'kinetic' ? 'Kinetic' : 'Energy';

  if (gap.code === 'no_candidates') {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `No paired ${partnerSlotLabel} weapons recorded across ${formatMatchCountCompact(gap.totalMatches)}.`,
    };
  }
  if (gap.code === 'single_candidate') {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `Only 1 ${partnerSlotLabel} partner recorded — needs ${gap.minCandidatesRequired}+ distinct partners with ${gap.minGamesRequired}+ matches each.`,
    };
  }
  if (gap.code === 'single_qualifying_candidate') {
    return {
      kind: 'pairing',
      label: 'Best Pairing',
      detail: `Only 1 ${partnerSlotLabel} partner has ${gap.minGamesRequired}+ matches (next closest has ${gap.secondGames}/${gap.minGamesRequired}).`,
    };
  }
  return {
    kind: 'pairing',
    label: 'Best Pairing',
    detail: `Needs ${gap.minGamesRequired}+ matches on ${gap.minCandidatesRequired}+ ${partnerSlotLabel} partners (most played has ${gap.topGames}/${gap.minGamesRequired}).`,
  };
}

export function formatExoticPairingGap(
  anchorLabel: string,
  gap: ExoticPairingGap,
): AnchorInsightGapReason {
  if (gap.code === 'no_candidates') {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: 'No Exotic armor snapshots recorded across these matches.',
    };
  }
  if (gap.code === 'single_candidate') {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: `Only 1 Exotic armor worn with ${anchorLabel} — needs ${gap.minCandidatesRequired}+ Exotics with ${gap.minGamesRequired}+ matches each.`,
    };
  }
  if (gap.code === 'single_qualifying_candidate') {
    return {
      kind: 'exotic',
      label: 'Best Exotic Pairing',
      detail: `Only 1 Exotic armor has ${gap.minGamesRequired}+ matches (next closest has ${gap.secondGames}/${gap.minGamesRequired}).`,
    };
  }
  return {
    kind: 'exotic',
    label: 'Best Exotic Pairing',
    detail: `Needs ${gap.minGamesRequired}+ matches on ${gap.minCandidatesRequired}+ Exotics (most played has ${gap.topGames}/${gap.minGamesRequired}).`,
  };
}

export function formatMapFitGap(
  anchorLabel: string,
  gap: MapFitGap,
): AnchorInsightGapReason {
  return {
    kind: 'mapFit',
    label: 'Map Fit & Pivots',
    detail: `Needs ${gap.minGearGamesRequired}+ matches with ${anchorLabel} and ${gap.minOtherGamesRequired}+ matches on other gear on the same map.`,
  };
}

export function formatMapFitNoFinding(
  anchorLabel: string,
  eligibleMapsCount: number,
): AnchorInsightGapReason {
  return {
    kind: 'mapFit',
    label: 'Map Fit & Pivots',
    detail: `${anchorLabel} met or beat your baseline across all ${eligibleMapsCount} eligible ${eligibleMapsCount === 1 ? 'map' : 'maps'} in this window.`,
    tone: 'positive',
  };
}
