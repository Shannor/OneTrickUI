import { cn } from '~/lib/utils';

const KILL_SHARE_DOMINANCE_GAP = 15;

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
