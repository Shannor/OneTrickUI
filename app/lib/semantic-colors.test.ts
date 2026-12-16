import { describe, expect, it } from 'vitest';

import {
  MATCH_OUTCOME_BANNER_CLASSES,
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_TEXT_CLASSES,
  getEfficiencyColorClass,
  getKdColorClass,
  getWinRateColorClass,
} from './semantic-colors';

describe('semantic-colors helpers', () => {
  it('classifies win rate around the 50% threshold with neutral fallback', () => {
    expect(getWinRateColorClass(50)).toBe(SEMANTIC_TEXT_CLASSES.positive);
    expect(getWinRateColorClass(72)).toBe(SEMANTIC_TEXT_CLASSES.positive);
    expect(getWinRateColorClass(49)).toBe(SEMANTIC_TEXT_CLASSES.negative);
    expect(getWinRateColorClass(0)).toBe(SEMANTIC_TEXT_CLASSES.negative);
    expect(getWinRateColorClass(null)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
    expect(getWinRateColorClass(undefined)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
    expect(getWinRateColorClass(Number.NaN)).toBe(
      SEMANTIC_TEXT_CLASSES.neutral,
    );
  });

  it('classifies K/D around the 1.0 threshold with neutral fallback', () => {
    expect(getKdColorClass(1)).toBe(SEMANTIC_TEXT_CLASSES.positive);
    expect(getKdColorClass(1.65)).toBe(SEMANTIC_TEXT_CLASSES.positive);
    expect(getKdColorClass(0.99)).toBe(SEMANTIC_TEXT_CLASSES.negative);
    expect(getKdColorClass(0)).toBe(SEMANTIC_TEXT_CLASSES.negative);
    expect(getKdColorClass(null)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
    expect(getKdColorClass(undefined)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
    expect(getKdColorClass(Number.NaN)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
  });

  it('uses the shared Efficiency accent for valid values and neutral for empty values', () => {
    expect(getEfficiencyColorClass(2.1)).toBe(SEMANTIC_TEXT_CLASSES.efficiency);
    expect(getEfficiencyColorClass(0)).toBe(SEMANTIC_TEXT_CLASSES.efficiency);
    expect(getEfficiencyColorClass(null)).toBe(SEMANTIC_TEXT_CLASSES.neutral);
    expect(getEfficiencyColorClass(undefined)).toBe(
      SEMANTIC_TEXT_CLASSES.neutral,
    );
    expect(getEfficiencyColorClass(Number.NaN)).toBe(
      SEMANTIC_TEXT_CLASSES.neutral,
    );
  });

  it('standardizes positive/negative badges and banners on emerald and red tokens', () => {
    expect(SEMANTIC_BADGE_CLASSES.positive).toContain('emerald');
    expect(SEMANTIC_BADGE_CLASSES.negative).toContain('red');
    expect(SEMANTIC_BADGE_CLASSES.negative).not.toContain('rose');
    expect(SEMANTIC_BADGE_CLASSES.negative).not.toContain('destructive');
    expect(MATCH_OUTCOME_BANNER_CLASSES.victory).toContain('emerald');
    expect(MATCH_OUTCOME_BANNER_CLASSES.victory).not.toContain('green');
    expect(MATCH_OUTCOME_BANNER_CLASSES.defeat).toContain('red');
  });
});
