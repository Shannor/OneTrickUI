import { EVEN_KD_TARGET, EVEN_WIN_RATE_PCT } from '~/lib/metrics';

export const SEMANTIC_TEXT_CLASSES = {
  positive: 'text-emerald-600 dark:text-emerald-400',
  negative: 'text-red-600 dark:text-red-400',
  efficiency: 'text-sky-600 dark:text-sky-400',
  neutral: 'text-foreground',
} as const;

export const SEMANTIC_BADGE_CLASSES = {
  positive:
    'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  negative: 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400',
} as const;

export const MATCH_OUTCOME_BANNER_CLASSES = {
  victory:
    'bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100',
  defeat: 'bg-red-200 text-red-900 dark:bg-red-900 dark:text-red-100',
} as const;

export function getWinRateColorClass(
  winPct: number | null | undefined,
): string {
  if (winPct == null || Number.isNaN(winPct)) {
    return SEMANTIC_TEXT_CLASSES.neutral;
  }
  return winPct >= EVEN_WIN_RATE_PCT
    ? SEMANTIC_TEXT_CLASSES.positive
    : SEMANTIC_TEXT_CLASSES.negative;
}

export function getKdColorClass(kd: number | null | undefined): string {
  if (kd == null || Number.isNaN(kd)) {
    return SEMANTIC_TEXT_CLASSES.neutral;
  }
  return kd >= EVEN_KD_TARGET
    ? SEMANTIC_TEXT_CLASSES.positive
    : SEMANTIC_TEXT_CLASSES.negative;
}

export function getEfficiencyColorClass(
  kda: number | null | undefined,
): string {
  if (kda == null || Number.isNaN(kda)) {
    return SEMANTIC_TEXT_CLASSES.neutral;
  }
  return SEMANTIC_TEXT_CLASSES.efficiency;
}
