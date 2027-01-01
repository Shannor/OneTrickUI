import { afterEach, describe, expect, it, vi } from 'vitest';

import { isSimilarityV2Enabled } from './similarity-v2';

describe('isSimilarityV2Enabled', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('disables V2 when ENABLE_SIMILARITY_V2 is false', () => {
    vi.stubEnv('ENABLE_SIMILARITY_V2', 'false');
    expect(isSimilarityV2Enabled()).toBe(false);
  });

  it.each([undefined, 'true', '1'])(
    'enables V2 when ENABLE_SIMILARITY_V2 is %s',
    (value) => {
      vi.stubEnv('ENABLE_SIMILARITY_V2', value);
      expect(isSimilarityV2Enabled()).toBe(true);
    },
  );
});
