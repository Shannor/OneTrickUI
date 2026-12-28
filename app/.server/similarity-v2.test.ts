import { afterEach, describe, expect, it } from 'vitest';

import { isSimilarityV2Enabled } from './similarity-v2';

describe('isSimilarityV2Enabled', () => {
  const originalValue = process.env.ENABLE_SIMILARITY_V2;

  afterEach(() => {
    if (originalValue === undefined) {
      delete process.env.ENABLE_SIMILARITY_V2;
    } else {
      process.env.ENABLE_SIMILARITY_V2 = originalValue;
    }
  });

  it('returns false when ENABLE_SIMILARITY_V2 is unset or not true', () => {
    delete process.env.ENABLE_SIMILARITY_V2;
    expect(isSimilarityV2Enabled()).toBe(false);

    process.env.ENABLE_SIMILARITY_V2 = 'false';
    expect(isSimilarityV2Enabled()).toBe(false);

    process.env.ENABLE_SIMILARITY_V2 = '1';
    expect(isSimilarityV2Enabled()).toBe(false);
  });

  it('returns true only when ENABLE_SIMILARITY_V2 is exactly true', () => {
    process.env.ENABLE_SIMILARITY_V2 = 'true';
    expect(isSimilarityV2Enabled()).toBe(true);
  });
});
