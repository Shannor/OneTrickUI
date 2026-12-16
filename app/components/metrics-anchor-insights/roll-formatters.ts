import type { GameMode } from '~/api';
import type {
  NormalizedTraitPerk,
  RollModeBucket,
  WeaponRollCandidate,
  WeaponRollComparisonGap,
} from '~/lib/metrics-perk-insights';

export interface RollComparisonGapDisplay {
  kind: 'rollComparison';
  label: string;
  detail: string;
}

export interface RollModeDisplayLabels {
  label: string;
  sizeTag: '3v3' | '6v6';
}

export function formatRollModeBucketLabel(
  bucket: RollModeBucket,
  modes: readonly GameMode[],
): RollModeDisplayLabels {
  if (bucket === 'threeVsThree') {
    const hasTrials = modes.includes('trials');
    const hasComp = modes.includes('competitive');
    if (hasTrials && !hasComp) {
      return { label: 'Trials', sizeTag: '3v3' };
    }
    if (hasComp && !hasTrials) {
      return { label: 'Comp', sizeTag: '3v3' };
    }
    return { label: 'Comp & Trials', sizeTag: '3v3' };
  }

  const hasControl = modes.includes('quickplay');
  const hasIronBanner = modes.includes('ironBanner');
  if (hasControl && !hasIronBanner) {
    return { label: 'Control', sizeTag: '6v6' };
  }
  if (hasIronBanner && !hasControl) {
    return { label: 'Iron Banner', sizeTag: '6v6' };
  }
  return { label: 'Control & IB', sizeTag: '6v6' };
}

export function formatTraitPerkList(
  perks: readonly NormalizedTraitPerk[],
): string {
  if (perks.length === 0) {
    return 'Unknown Roll';
  }
  return perks.map((perk) => perk.name).join(' + ');
}

export function formatRollLabel(candidate: WeaponRollCandidate): string {
  const displayPerks =
    candidate.differentiatingPerks.length > 0
      ? candidate.differentiatingPerks
      : candidate.traitPerks;
  const baseLabel = formatTraitPerkList(displayPerks);
  if (candidate.copyIndex !== undefined) {
    return `${baseLabel} (Copy #${candidate.copyIndex})`;
  }
  return baseLabel;
}

export function formatRollComparisonGap(
  gap: WeaponRollComparisonGap,
): RollComparisonGapDisplay {
  if (gap.code === 'no_trait_telemetry') {
    return {
      kind: 'rollComparison',
      label: 'Roll vs. Roll',
      detail: `No active weapon trait perk snapshots recorded for ${gap.weaponName} yet.`,
    };
  }
  if (gap.code === 'single_roll_recorded') {
    return {
      kind: 'rollComparison',
      label: 'Roll vs. Roll',
      detail: `Only 1 trait perk roll recorded for ${gap.weaponName} — needs ${gap.minRollsRequired}+ distinct rolls with ${gap.minGamesRequired}+ matches each.`,
    };
  }
  if (gap.code === 'single_qualifying_roll') {
    return {
      kind: 'rollComparison',
      label: 'Roll vs. Roll',
      detail: `Only 1 ${gap.weaponName} roll has ${gap.minGamesRequired}+ matches (next closest has ${gap.secondRollGames}/${gap.minGamesRequired}).`,
    };
  }
  return {
    kind: 'rollComparison',
    label: 'Roll vs. Roll',
    detail: `Needs ${gap.minGamesRequired}+ matches on ${gap.minRollsRequired}+ ${gap.weaponName} rolls (most played has ${gap.topRollGames}/${gap.minGamesRequired}).`,
  };
}
