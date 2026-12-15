import { describe, expect, it } from 'vitest';

import { formatWinLossRecord } from './win-loss-record';

describe('formatWinLossRecord', () => {
  it('formats all supported display styles', () => {
    expect(formatWinLossRecord(12, 6)).toBe('12W–6L');
    expect(formatWinLossRecord(12, 6, 'compact')).toBe('12W-6L');
    expect(formatWinLossRecord(12, 6, 'spaced-parens')).toBe('(12W - 6L)');
    expect(formatWinLossRecord(12, 6, 'en-dash')).toBe('12W–6L');
    expect(formatWinLossRecord(12, 6, 'numeric-parens')).toBe('(12-6)');
  });
});
